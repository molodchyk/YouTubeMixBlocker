// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { createPageLog, getQuickVideo, getStandaloneVideoUrl, hasCleanedWatchLink } from "./model.js";

test("recovery keeps a verified video timestamp and drops the queue, tracking and other page data", () => {
  const videoId = "v8jq3M_d-rk";
  const base = `https://www.youtube.com/watch?v=${videoId}`;
  for (const t of ["12", "51s", "2m30s", "1h12m", "1h2m3s"]) {
    const url = `${base}&t=${t}&list=RDabc&index=3&si=tracking#private`;
    assert.equal(getStandaloneVideoUrl({ videoId, url }), base + "&t=" + t);
  }
  for (const t of ["1s%26list%3DRDother", "hello", "-1", "3s&t=4s", "1h4h", "", "10000000"]) {
    assert.equal(getStandaloneVideoUrl({ videoId, url: base + "&t=" + t }), base);
  }
  assert.equal(getStandaloneVideoUrl({ videoId, url: base + "&v=other" }), "");
  assert.equal(getStandaloneVideoUrl({ videoId, url: "https://example.net/watch?v=" + videoId + "&t=25" }), base);
});

test("a quick recovery needs one distinct playable choice with a useful title", () => {
  const video = { videoId: "v8jq3M_d-rk", card: { title: "Test track" } };
  assert.equal(getQuickVideo([]), null);
  assert.equal(getQuickVideo([{ videoId: video.videoId, listId: "RDMM" }]), null);
  assert.deepEqual(getQuickVideo([{ listId: "RDMM" }, video, video]), {
    url: "https://www.youtube.com/watch?v=v8jq3M_d-rk", title: "Test track"
  });
  assert.equal(getQuickVideo([video, { ...video, videoId: "t5xKlvRdc3q" }]), null);
});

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
