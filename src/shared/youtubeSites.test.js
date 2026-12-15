// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedContentSender } from "../app/background/messageValidation.js";
import { isSupportedYouTubeTab } from "../platform/chrome/popup.js";
import { canonicalizeDiagnosticPageUrl } from "../features/diagnostics/core/pageIdentity.js";
import { getStandaloneVideoUrl } from "../features/diagnostics/popup/model.js";
import { getCleanMixUrl, getWatchOrPlaylistLink } from "../features/mix-blocking/core/mixUrl.js";

test("the popup, background and diagnostics agree on the two YouTube sites", () => {
  for (const [url, allowed] of [
    ["https://m.youtube.com/results?search_query=music", true],
    ["https://www.youtube.com/", true],
    ["http://www.youtube.com/", true],
    ["http://m.youtube.com/", false],
    ["https://m.youtube.com:8443/", false],
    ["https://m.youtube.com.example.org/", false],
    ["https://other@m.youtube.com/", false],
    ["https://music.youtube.com/", false],
    ["https://youtube.com/", false],
    ["about:blank", false]
  ]) {
    const sender = { url, tab: { id: 2 }, frameId: 0 };
    assert.equal(isSupportedYouTubeTab({ url }), allowed, url);
    assert.equal(isAllowedContentSender(sender), allowed, url);
    assert.equal(isAllowedContentSender({ ...sender, frameId: 1 }), false, url);
    assert.equal(canonicalizeDiagnosticPageUrl(url), allowed ? url : "", url);
  }
});

test("mobile Mix cleanup and Open video keep an unambiguous start time on mobile", () => {
  const videoId = "v8jq3M_d-rk";
  const single = "https://m.youtube.com/watch?v=" + videoId + "&t=45s";
  const url = single + "&list=RD" + videoId + "&start_radio=1&index=2";
  assert.equal(getWatchOrPlaylistLink(url).isMix, true);
  assert.equal(getCleanMixUrl(url), single);
  assert.equal(getStandaloneVideoUrl({ videoId, url: url + "&si=discard" }), single);
  for (const list of ["PLnormal", "RDCLAK5uy_music"]) {
    const playlist = single + "&list=" + list + "&index=3";
    assert.equal(getCleanMixUrl(playlist), playlist);
    assert.equal(getWatchOrPlaylistLink(playlist).isMix, false);
  }
});
