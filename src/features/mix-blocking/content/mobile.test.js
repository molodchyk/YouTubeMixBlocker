// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import test from "node:test";
import assert from "node:assert/strict";
import { findRendererContainer } from "./targetResolver.js";
import { getBlockEligibility } from "./blocking/eligibility.js";
import { isInPlaybackQueue } from "./surface.js";
import { isRelevantMixScanRoot, normalizeMixScanRoot } from "./scanRoots.js";
import { MANUAL_CARD_SELECTOR } from "./manual/analysis.js";
import { handleMixLink } from "./blocking/blocker.js";

test.before(() => { globalThis.document = {}; });
test.after(() => { delete globalThis.document; });

// Mobile search gives every action on the song and on the Mix the same URL.
// Model a card before the thumbnail duration or localized labels have loaded.
function mobileCard(tag, overlay = false) {
  const has = (selector, token) => selector.split(", ").includes(token);
  const links = ["a.media-item-thumbnail-container[href]", ".media-item-extra-endpoint", ".media-item-metadata > a[href]"].map(action => ({
    href: "https://m.youtube.com/watch?v=abcdefghijk&list=RDabcdefghijk&start_radio=1",
    getAttribute(name) { return name === "href" ? this.href : null; },
    matches: selector => has(selector, action),
    closest: selector => has(selector, tag) ? card : null
  }));
  const card = {
    tagName: tag.toUpperCase(),
    closest: selector => has(selector, tag) ? card : null,
    hasAttribute: () => false,
    getAttribute: () => null,
    matches: selector => has(selector, tag),
    querySelector: selector => (overlay && selector.includes(".radioBottomOverlayHost"))
      ? {} : links.find(link => link.matches(selector)) || null,
    querySelectorAll: selector => links.filter(link => link.matches(selector))
  };
  return { card, links };
}

test("all three identical mobile actions keep the song but hide the radio card", () => {
  for (const [tag, hidden] of [
    ["ytm-video-with-context-renderer", false], ["ytm-compact-video-renderer", false],
    ["ytm-compact-radio-renderer", true], ["ytm-radio-renderer", true]
  ]) {
    const { card, links } = mobileCard(tag);
    assert.ok(card.matches(MANUAL_CARD_SELECTOR), tag);
    for (const link of links) {
      assert.equal(findRendererContainer(link), card);
      assert.equal(normalizeMixScanRoot(link), card);
      const decision = getBlockEligibility(link, card, { assumeTriggerVisible: true });
      assert.equal(decision.eligible, hidden, tag);
      assert.equal(decision.reason, hidden ? "explicit-mix-marker" : "standalone-video-with-rd-link");
    }
  }
});

test("three radio links on one mobile song need one marker check and no layout reads", t => {
  globalThis.window = { location: new URL("https://m.youtube.com/results") };
  t.after(() => { delete globalThis.window; });
  const { card, links } = mobileCard("ytm-video-with-context-renderer");
  let probes = 0;
  const matches = card.matches;
  card.matches = selector => {
    if (selector.includes(".radioBottomOverlayHost")) probes++;
    return matches(selector);
  };
  for (let scan = 1; scan <= 2; scan++) {
    const standaloneVideos = new WeakSet();
    for (const link of links) {
      link.getBoundingClientRect = () => assert.fail("measured an ordinary mobile song");
      const result = handleMixLink(link, { standaloneVideos });
      assert.equal(result.standaloneRdLink, true);
      assert.equal(result.removed, false);
    }
    assert.equal(probes, scan);
  }
});

test("a late mobile radio overlay wins over the generic video renderer", () => {
  const { card, links } = mobileCard("ytm-video-with-context-renderer", true);
  assert.equal(isRelevantMixScanRoot(card), true);
  const decision = getBlockEligibility(links[0], card, { assumeTriggerVisible: true });
  assert.equal(decision.eligible, true);
  assert.ok(decision.explicitSignals.includes("overlay:mobile-radio"));
});

test("a mobile radio-style overlay cannot turn an ordinary album or editorial playlist into a Mix", t => {
  globalThis.window = { location: new URL("https://m.youtube.com/watch?v=abcdefghijk") };
  t.after(() => { delete globalThis.window; });
  for (const list of ["OLAK5uy_test", "RDCLAK5uy_music", "PLordinary"]) {
    const { card, links } = mobileCard("ytm-compact-radio-renderer", true);
    assert.ok(card.querySelector(".radioBottomOverlayHost"));
    for (const link of links) {
      link.href = "https://m.youtube.com/watch?v=abcdefghijk&list=" + list + "&index=3";
      const result = handleMixLink(link);
      assert.equal(result.matched, false, list);
      assert.equal(result.removed, false, list);
    }
  }
});

test("skip the mobile playback queue and playlist rows, including collapsed panels", () => {
  for (const tag of ["ytm-playlist-panel-renderer", "ytm-playlist-panel-video-renderer", "ytm-playlist-video-renderer"]) {
    assert.equal(isInPlaybackQueue({ closest: selector => selector.split(", ").includes(tag) }), true, tag);
  }
});
