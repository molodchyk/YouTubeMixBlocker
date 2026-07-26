// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import {
  getCleanMixUrl,
  getMixKey,
  getMixListId,
  getMixUrlDetails,
  isMixUrl
} from "./mixUrl.js";

const baseUrl = "https://www.youtube.com/";
const mixUrl = "https://www.youtube.com/watch?v=abc123&list=RDabc123&start_radio=1";

test("recognizes RD playlist URLs and extracts decision identifiers", () => {
  assert.equal(isMixUrl(mixUrl, baseUrl), true);
  assert.equal(getMixListId(mixUrl, baseUrl), "RDabc123");
  assert.equal(getMixKey(mixUrl, baseUrl), "abc123|RDabc123");
  assert.deepEqual(getMixUrlDetails(mixUrl, baseUrl), {
    videoId: "abc123",
    listId: "RDabc123",
    startRadio: true
  });
});

test("does not classify ordinary playlists as Mixes", () => {
  const playlistUrl = "/watch?v=abc123&list=PLcourse";

  assert.equal(isMixUrl(playlistUrl, baseUrl), false);
  assert.equal(getMixListId(playlistUrl, baseUrl), "");
  assert.equal(getCleanMixUrl(playlistUrl, baseUrl), playlistUrl);
});

test("cleans absolute and relative Mix watch URLs", () => {
  assert.equal(
    getCleanMixUrl(mixUrl, baseUrl),
    "https://www.youtube.com/watch?v=abc123"
  );
  assert.equal(
    getCleanMixUrl("/watch?v=abc123&list=RDabc123&start_radio=1", baseUrl),
    "/watch?v=abc123"
  );
});
