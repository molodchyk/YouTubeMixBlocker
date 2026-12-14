// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import {
  getCleanMixUrl,
  getMixKey,
  getMixListId,
  getMixUrlDetails,
  getWatchOrPlaylistLink,
  getWatchOrPlaylistListId,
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

test("keeps editorial Music playlists and their individual tracks intact", () => {
  const listId = "RDCLAK5uy_example";
  for (const path of [
    "/playlist?list=" + listId + "&playnext=1",
    "/watch?v=track&list=" + listId + "&index=3&t=71s#chapter",
    "/watch?v=track&%6cist=%52DCLAK5uy_example"
  ]) {
    assert.deepEqual(getWatchOrPlaylistLink(path, baseUrl), { listId, isMix: false });
    assert.equal(getWatchOrPlaylistListId(path, baseUrl), listId);
    assert.equal(getMixListId(path, baseUrl), "");
    assert.equal(isMixUrl(path), false);
    assert.equal(getCleanMixUrl(path, baseUrl), path);
  }
});

test("still cleans an explicitly started radio and genuine Mix variants", () => {
  for (const suffix of [
    "RDCLAK5uy_example&start_radio=1", "RDtrack", "RDMM", "RDATexample", "RDEMexample"
  ]) {
    const path = "/watch?v=track&list=" + suffix + "&index=3&t=71s";
    assert.equal(getWatchOrPlaylistLink(path, baseUrl).isMix, true);
    assert.equal(isMixUrl(path), true);
    assert.equal(getCleanMixUrl(path, baseUrl), "/watch?v=track&t=71s");
  }
});

test("cleans absolute and relative Mix watch URLs", () => {
  assert.equal(
    getCleanMixUrl(mixUrl, baseUrl),
    "https://www.youtube.com/watch?v=abc123"
  );
  assert.equal(
    getCleanMixUrl("/watch?v=abc123&list=RDabc123&start_radio=1&index=4&t=20s", baseUrl),
    "/watch?v=abc123&t=20s"
  );
});

test("keeps collection destinations and external links intact", () => {
  for (const url of [
    "/watch?list=RDMM",
    "/playlist?list=RDMM",
    "/results?list=RDMM",
    "https://example.com/watch?v=abc123&list=RDabc123"
  ]) {
    assert.equal(getCleanMixUrl(url, baseUrl), url);
  }
});

test("card links require a playlist parameter on a YouTube watch or playlist destination", () => {
  assert.equal(getWatchOrPlaylistListId("#menu", mixUrl), "");
  assert.equal(getWatchOrPlaylistListId("#menu?list=RDnote", mixUrl), "");
  assert.equal(getWatchOrPlaylistListId("", mixUrl), "");
  assert.equal(getWatchOrPlaylistListId("/results?list=RDabc123", baseUrl), "");
  assert.equal(getWatchOrPlaylistListId("https://example.com/watch?list=RDabc123", baseUrl), "");
  assert.equal(getWatchOrPlaylistListId("/watch?v=abc123&%6cist=%52%44abc123", baseUrl), "RDabc123");
  assert.equal(getWatchOrPlaylistListId("/playlist?list=RDabc123", baseUrl), "RDabc123");
});
