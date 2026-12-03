// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { createPageLog, getStandaloneVideoUrl, hasCleanedWatchLink } from "./model.js";

test("bounds page-controlled active-tab fields in copied logs", () => {
  const log = createPageLog({
    state: {},
    activeTab: {
      title: "t".repeat(5000),
      url: `https://www.youtube.com/watch?v=abc&payload=${"u".repeat(5000)}`
    },
    manifest: {}
  });

  assert.equal(log.activeTab.title.length, 240);
  assert.equal(log.activeTab.url.length, 1000);
});

test("shows the cleaned-link confirmation only on the matching watch page", () => {
  const state = {
    diagnosticContext: {
      page: { pathname: "/watch", url: "https://www.youtube.com/watch?v=abc" }
    },
    currentPageUrlCleanEvents: [{ cleanedUrl: "/watch?v=abc" }]
  };

  assert.equal(hasCleanedWatchLink(state), true);
  state.diagnosticContext.page.url = "https://www.youtube.com/watch?v=next";
  assert.equal(hasCleanedWatchLink(state), false);
  state.diagnosticContext.page.pathname = "/results";
  assert.equal(hasCleanedWatchLink(state), false);
});

test("opens only the identified video, without playlist or tracking parameters", () => {
  const videoId = "v8jq3M_d-rk";
  assert.equal(getStandaloneVideoUrl({
    videoId,
    url: `https://www.youtube.com/watch?v=${videoId}&list=RD${videoId}&start_radio=1&si=example`,
    triggerLink: { videoId },
    card: { primaryVideoId: videoId }
  }), `https://www.youtube.com/watch?v=${videoId}`);
  assert.equal(getStandaloneVideoUrl({
    card: { primaryLink: { videoId } }
  }), `https://www.youtube.com/watch?v=${videoId}`);
});

test("omits a recovery link when the card has no usable or unambiguous video ID", () => {
  assert.equal(getStandaloneVideoUrl({ listId: "RDMM" }), "");
  assert.equal(getStandaloneVideoUrl({ videoId: "x&list=RDMM" }), "");
  assert.equal(getStandaloneVideoUrl({
    videoId: "v8jq3M_d-rk",
    card: { primaryVideoId: "t5xKlvRdc3q" }
  }), "");
});
