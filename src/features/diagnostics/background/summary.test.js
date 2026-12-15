// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk


import assert from "node:assert/strict";
import test from "node:test";

import { summarizePage } from "./summary.js";
import {
  getEventTitle,
  getQuickVideo,
  getStandaloneVideoUrl,
  hasCleanedWatchLink,
  isEventMarked
} from "../popup/model.js";

const videoId = "v8jq3M_d-rk";
const url = "https://www.youtube.com/watch?v=" + videoId;
const event = {
  eventId: "song", type: "card-blocked", surface: "search",
  listId: "RD" + videoId, videoId,
  card: {
    title: "Misty",
    primaryLink: { videoId, url: url + "&list=RD" + videoId + "&t=45s&index=2" },
    position: { slot: 2, totalSlots: 13 },
    dom: "private-markup".repeat(300)
  }
};

function fixture(events) {
  return {
    session: { id: "session-1" }, page: { url, pathname: "/watch" },
    browser: { metadata: "private-browser" }, count: 1, placements: 1,
    bySurface: { search: 1 }, events,
    userIssues: [
      { type: "incorrectly-blocked", targetEventId: "song" },
      { type: "missed-visible-mix", capture: {
        status: "captured", summary: { likelyCandidates: 2 }, candidates: ["private-card"]
      } }
    ],
    unblockedCandidates: ["private-candidate"]
  };
}

test("live view keeps all UI data and excludes verbose diagnostic evidence", () => {
  const full = fixture([event, { type: "url-cleaned", cleanedUrl: url, originalUrl: "private-url" }]);
  const view = JSON.parse(JSON.stringify(summarizePage(full)));
  const [item] = view.currentPageBlockedItems;
  assert.equal(view.diagnosticContext.session.id, "session-1");
  assert.equal(view.currentPageBlockedPlacements, 1);
  assert.deepEqual(view.currentPageBlockedBySurface, { search: 1 });
  assert.equal(getEventTitle(item), getEventTitle(event));
  assert.deepEqual(item.position, event.card.position);
  assert.deepEqual(getQuickVideo([item]), { url: url + "&t=45s", title: "Misty" });
  assert.equal(hasCleanedWatchLink(view), true);
  assert.equal(isEventMarked(view.currentPageUserIssues, item.eventId), true);
  assert.equal(view.currentPageUserIssues[1].capture.summary.likelyCandidates, 2);
  assert.doesNotMatch(JSON.stringify(view), /private-/);
  assert.ok(JSON.stringify(view).length < JSON.stringify(full).length / 4);
  assert.ok(full.events[0].card.dom.length > 3000);
});

test("projection preserves conflicting identities, title fallbacks and primary-link timing", () => {
  for (const patch of [
    { triggerLink: { videoId: "t5xKlvRdc3q" } },
    { card: { primaryVideoId: "t5xKlvRdc3q" } },
    { card: { primaryLink: { videoId: "t5xKlvRdc3q" } } },
    { card: null, listId: "", triggerLink: { ariaLabel: "Recording", url: url + "&t=90" } },
    { url: url + "&v=t5xKlvRdc3q" },
    { card: null, label: "Only a label", videoId: null }
  ]) {
    const source = { ...event, ...patch };
    const [item] = summarizePage(fixture([source])).currentPageBlockedItems;
    assert.equal(getEventTitle(item), getEventTitle(source));
    assert.equal(getStandaloneVideoUrl(item), getStandaloneVideoUrl(source));
    assert.deepEqual(getQuickVideo([item]), getQuickVideo([source]));
  }
});
