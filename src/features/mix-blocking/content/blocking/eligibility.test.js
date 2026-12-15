// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";

import {
  collectExplicitMixSignals,
  collectStandaloneVideoSignals,
  evaluateBlockEligibility,
  getBlockEligibility,
  isPreviouslyHandledMix
} from "./eligibility.js";
import {
  getCardLinkKind,
  getCandidateRole,
  getPrimaryCardLink
} from "../evidence.js";

test("keeps an ordinary renderer with only a hidden secondary RD link", () => {
  const result = evaluateBlockEligibility({
    explicitSignals: [],
    linkKind: "secondary",
    triggerVisible: false
  });

  assert.equal(result.eligible, false);
  assert.equal(result.reason, "hidden-rd-link-without-mix-marker");
});

test("handles a same-key rescan before hidden-link eligibility is revisited", () => {
  assert.equal(isPreviouslyHandledMix({
    blockedMixKey: "video|RDmix",
    currentMixKey: "video|RDmix",
    rendererMarked: true,
    rendererReported: true
  }), true);

  assert.equal(isPreviouslyHandledMix({
    blockedMixKey: "video|RDold",
    currentMixKey: "video|RDnew",
    rendererMarked: true,
    rendererReported: true
  }), false);
});

test("reuses same-key visibility after a marked renderer counter reset", () => {
  const link = {
    href: "https://www.youtube.com/watch?v=a&list=RDa",
    getBoundingClientRect: () => ({
      height: 0,
      width: 0,
      x: 0,
      y: 0
    }),
    matches: selector => selector.includes(
      "a.ytLockupMetadataViewModelTitle[href]"
    )
  };
  const card = {
    matches: () => false,
    querySelector: selector => (
      selector.includes("a.ytLockupMetadataViewModelTitle[href]")
        ? link
        : null
    ),
    querySelectorAll: () => []
  };
  const previousWindow = globalThis.window;
  const previousGetComputedStyle = globalThis.getComputedStyle;

  globalThis.window = {
    location: { href: "https://www.youtube.com/" }
  };
  globalThis.getComputedStyle = () => ({
    display: "none",
    opacity: "1",
    visibility: "visible"
  });

  try {
    const result = getBlockEligibility(link, card, {
      assumeTriggerVisible: true
    });

    assert.equal(result.eligible, true);
    assert.equal(result.reason, "visible-primary-rd-action");
    assert.equal(result.triggerVisible, true);
  } finally {
    globalThis.window = previousWindow;
    globalThis.getComputedStyle = previousGetComputedStyle;
  }
});

test("blocks a supplied-style modern visible primary RD action", () => {
  const card = {
    matches: () => false,
    querySelector: selector => (
      selector.includes("content-id-RD") ? { className: "content-id-RDabc" } : null
    ),
    querySelectorAll: () => []
  };
  const explicitSignals = collectExplicitMixSignals(card);
  const result = evaluateBlockEligibility({
    explicitSignals,
    linkKind: "primary",
    triggerVisible: true
  });

  assert.deepEqual(explicitSignals, ["dom:content-id-RD"]);
  assert.equal(result.eligible, true);
  assert.equal(result.reason, "explicit-mix-marker");
});

test("trusts a hidden RD anchor as a direct target only on the end screen", () => {
  const link = {
    closest: () => null,
    matches: selector => selector === "a[href]",
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ height: 0, width: 0, x: 0, y: 0 })
  };
  const previousGetComputedStyle = globalThis.getComputedStyle;
  globalThis.getComputedStyle = () => ({
    display: "none",
    opacity: "1",
    visibility: "visible"
  });

  try {
    assert.equal(getBlockEligibility(link, link).eligible, false);

    link.closest = selector => (
      selector.includes("a.ytp-modern-videowall-still") ? link : null
    );
    const result = getBlockEligibility(link, link);
    assert.equal(result.eligible, true);
    assert.equal(result.reason, "direct-rd-target");
  } finally {
    globalThis.getComputedStyle = previousGetComputedStyle;
  }
});

test("requires a system Mix label on a generic collection stack", () => {
  const stack = {
    matches: selector => selector.includes("yt-collections-stack"),
    querySelectorAll: () => [],
    textContent: "18 videos"
  };
  assert.deepEqual(collectExplicitMixSignals(stack), []);

  stack.textContent = "Mix";
  assert.deepEqual(collectExplicitMixSignals(stack), ["label:system-mix"]);
});

test("keeps a visible single-video thumbnail with a radio URL", () => {
  const link = {
    href: "https://www.youtube.com/watch?v=recording&list=RDrecording",
    matches: selector => selector.includes("#thumbnail")
  };
  const card = {
    matches: () => false,
    querySelector(selector) {
      if (selector.includes("#thumbnail")) return link;
      if (selector === "yt-thumbnail-view-model") return {};
      return null;
    },
    querySelectorAll: () => []
  };
  const result = getBlockEligibility(link, card, { assumeTriggerVisible: true });

  assert.equal(result.eligible, false);
  assert.equal(result.reason, "standalone-video-with-rd-link");
  assert.deepEqual(result.standaloneSignals, ["thumbnail:single-video"]);
  assert.equal(evaluateBlockEligibility({
    standaloneSignals: result.standaloneSignals,
    explicitSignals: ["dom:content-id-RD"]
  }).eligible, true);
});

test("keeps visible primary, title, and thumbnail RD actions blockable", () => {
  for (const linkKind of ["primary", "title", "thumbnail"]) {
    const result = evaluateBlockEligibility({
      explicitSignals: [],
      linkKind,
      triggerVisible: true
    });

    assert.equal(result.eligible, true, linkKind);
    assert.equal(result.reason, "visible-primary-rd-action", linkKind);
  }
});

function searchVideo() {
  const href = "https://www.youtube.com/watch?v=song&list=RDsong&start_radio=1";
  const title = { href }, thumbnail = { href };
  const nodes = new Map([
    ["ytd-channel-name", {}],
    ["a#video-title[href]", title],
    ["ytd-thumbnail a#thumbnail[href]", thumbnail]
  ]);
  const card = {
    matches: selector => selector === "ytd-video-renderer",
    querySelector: selector => nodes.get(selector) || null,
    querySelectorAll: () => []
  };
  return { card, title, thumbnail, nodes };
}

test("keeps a radio-linked search video before the duration overlay loads", () => {
  const { card, title, thumbnail } = searchVideo();
  for (const link of [title, thumbnail]) {
    const result = getBlockEligibility(link, card, { assumeTriggerVisible: true });
    assert.equal(result.eligible, false);
    assert.deepEqual(result.standaloneSignals, ["renderer:single-search-video"]);
  }
});

test("only a previously confirmed action survives a temporary search thumbnail or title swap", () => {
  for (const useTitle of [true, false]) {
    const { card, title, thumbnail, nodes } = searchVideo();
    const remaining = useTitle ? title : thumbnail;
    const missing = useTitle ? "ytd-thumbnail a#thumbnail[href]" : "a#video-title[href]";
    const inspect = link => getBlockEligibility(link, card, { assumeTriggerVisible: true });
    const signal = ["renderer:single-search-video"];
    assert.deepEqual(inspect(remaining).standaloneSignals, signal);
    nodes.delete(missing);
    assert.deepEqual(inspect(remaining).standaloneSignals, signal);
    assert.deepEqual(inspect(remaining).standaloneSignals, signal);
    assert.equal(inspect(remaining).eligible, false);
    nodes.set("ytd-channel-name", {});
    assert.deepEqual(inspect(remaining).standaloneSignals, []);
  }
});

test("recycling or contradictory evidence invalidates a confirmed search pair", () => {
  for (const change of ["mix", "collection", "new-link", "different-id", "no-channel", "mismatch"]) {
    const { card, title, thumbnail, nodes } = searchVideo();
    const inspect = link => getBlockEligibility(link, card, { assumeTriggerVisible: true });
    const channel = nodes.get("ytd-channel-name");
    const href = title.href;
    inspect(title);
    nodes.delete("ytd-thumbnail a#thumbnail[href]");
    let remaining = title;
    const query = card.querySelector;
    if (change === "mix") nodes.set('[data-is-mix="true"]', {});
    if (change === "collection") card.querySelector = s => s.includes("yt-collection-thumbnail-view-model") ? {} : query(s);
    if (change === "new-link") nodes.set("a#video-title[href]", remaining = { href });
    if (change === "different-id") title.href = "https://www.youtube.com/watch?v=other&list=RDother";
    if (change === "no-channel") nodes.delete("ytd-channel-name");
    if (change === "mismatch") {
      thumbnail.href = "https://www.youtube.com/watch?v=other&list=RDother";
      nodes.set("ytd-thumbnail a#thumbnail[href]", thumbnail);
    }
    assert.deepEqual(inspect(remaining).standaloneSignals, [], change);
    card.querySelector = query;
    title.href = href;
    nodes.set("ytd-channel-name", channel);
    nodes.set("a#video-title[href]", title);
    nodes.delete("ytd-thumbnail a#thumbnail[href]");
    nodes.delete('[data-is-mix="true"]');
    assert.deepEqual(inspect(title).standaloneSignals, [], change);
  }
});

test("opening a diagnostic capture does not train the search decision", () => {
  const { card, title, nodes } = searchVideo();
  assert.deepEqual(collectStandaloneVideoSignals(card, title), ["renderer:single-search-video"]);
  nodes.delete("ytd-thumbnail a#thumbnail[href]");
  assert.deepEqual(getBlockEligibility(title, card, { assumeTriggerVisible: true }).standaloneSignals, []);
});

test("requires matching video, radio seed, channel and both actions", () => {
  const { card, title, thumbnail, nodes } = searchVideo();
  const get = () => collectStandaloneVideoSignals(card, thumbnail);
  title.href = "https://www.youtube.com/watch?v=other&list=RDother";
  assert.deepEqual(get(), []);
  title.href = thumbnail.href;
  nodes.delete("ytd-channel-name");
  assert.deepEqual(get(), []);
  nodes.set("ytd-channel-name", {});
  title.href = thumbnail.href = "https://www.youtube.com/watch?v=song&list=RDMM";
  assert.deepEqual(get(), []);
  title.href = thumbnail.href = "https://www.youtube.com/watch?v=song&list=RDsong";
  nodes.delete("a#video-title[href]");
  assert.deepEqual(get(), []);
});

test("explicit Mix markers and collection stacks override a matching search pair", () => {
  const { card, title, nodes } = searchVideo();
  nodes.set('[data-is-mix="true"]', {});
  assert.equal(getBlockEligibility(title, card, { assumeTriggerVisible: true }).eligible, true);
  nodes.delete('[data-is-mix="true"]');
  const original = card.querySelector;
  card.querySelector = s => s.includes("yt-collection-thumbnail-view-model") ? {} : original(s);
  assert.deepEqual(collectStandaloneVideoSignals(card, title), []);
});

test("keeps the plain video evidence when YouTube temporarily hides its thumbnail", () => {
  const radioLink = { href: "https://www.youtube.com/watch?v=recording&list=RDrecording" };
  const thumbnail = {
    href: "https://www.youtube.com/watch?v=recording",
    getBoundingClientRect: () => ({ height: 0, width: 0 })
  };
  const card = {
    matches: () => false,
    querySelector: () => null,
    querySelectorAll: () => [radioLink, thumbnail]
  };

  assert.deepEqual(collectStandaloneVideoSignals(card, radioLink), ["link:standalone-video-action"]);
  thumbnail.href = "https://www.youtube.com/watch?v=different";
  assert.deepEqual(collectStandaloneVideoSignals(card, radioLink), []);
});

test("blocks a secondary RD link with an explicit Mix marker", () => {
  const systemLabel = {
    getAttribute: () => "",
    textContent: "Mix"
  };
  const card = {
    matches: () => false,
    querySelector: () => null,
    querySelectorAll: selector => (
      selector.includes("yt-collections-stack") ? [systemLabel] : []
    )
  };
  const explicitSignals = collectExplicitMixSignals(card);
  const result = evaluateBlockEligibility({
    explicitSignals,
    linkKind: "secondary",
    triggerVisible: false
  });

  assert.deepEqual(explicitSignals, ["label:system-mix"]);
  assert.equal(result.eligible, true);
  assert.equal(result.reason, "explicit-mix-marker");
});

test("recognizes current lockup image and title links as primary selectors", () => {
  const imageLink = {};
  const titleLink = {};
  const imageCard = {
    matches: () => false,
    querySelector: selector => (
      selector.includes("a.ytLockupViewModelContentImage[href]")
        ? imageLink
        : null
    )
  };
  const titleCard = {
    matches: () => false,
    querySelector: selector => (
      selector.includes("a.ytLockupMetadataViewModelTitle[href]")
        ? titleLink
        : null
    )
  };

  assert.equal(getPrimaryCardLink(imageCard), imageLink);
  assert.equal(getPrimaryCardLink(titleCard), titleLink);
  assert.equal(getCardLinkKind(imageLink, imageLink), "primary");
  assert.equal(getCardLinkKind(titleLink, titleLink), "primary");
});

test("prefers a modern title over an earlier generic hidden RD anchor", () => {
  const hiddenRdLink = { id: "hidden-rd" };
  const titleLink = { id: "visible-title" };
  const card = {
    matches: () => false,
    querySelector(selector) {
      if (selector === "a[href*=\"/watch?v=\"]") return hiddenRdLink;
      if (selector.includes("a.ytLockupMetadataViewModelTitle[href]")) {
        return titleLink;
      }
      return null;
    }
  };

  assert.equal(getPrimaryCardLink(card), titleLink);
  assert.equal(getCardLinkKind(hiddenRdLink, titleLink), "secondary");
});

test("records a selected modern image action as a thumbnail relation", () => {
  const titleLink = {
    matches: selector => selector.includes("ytLockupMetadataViewModelTitle")
  };
  const imageLink = {
    matches: selector => selector.includes("ytLockupViewModelContentImage")
  };
  const card = {};

  assert.equal(getCardLinkKind(imageLink, titleLink), "thumbnail");
  assert.equal(
    getCandidateRole(imageLink, card, titleLink, imageLink),
    "thumbnail"
  );
});
