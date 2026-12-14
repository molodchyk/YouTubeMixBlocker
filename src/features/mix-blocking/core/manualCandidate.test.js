// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeManualCandidate,
  compareManualCandidates,
  createManualCandidateFingerprint
} from "./manualCandidate.js";

test("ranks RD and explicit Mix evidence as likely", () => {
  const rd = analyzeManualCandidate({ hasMixUrl: true });
  const collectionMix = analyzeManualCandidate({
    hasCollectionMarker: true,
    hasExactSystemMixLabel: true
  });

  assert.equal(rd.confidence, "definite");
  assert.equal(rd.likely, true);
  assert.equal(collectionMix.likely, true);
  assert.ok(collectionMix.evidence.includes("renderer:collection"));
});

test("keeps an ordinary collection card as context only", () => {
  const playlist = analyzeManualCandidate({
    hasCollectionMarker: true,
    hasPlaylistMarker: true
  });

  assert.equal(playlist.likely, false);
  assert.equal(playlist.confidence, "context");
});

test("records a standalone radio-linked video as context", () => {
  const video = analyzeManualCandidate({
    hasMixUrl: true,
    hasStandaloneVideoEvidence: true,
    hasMixText: true
  });
  assert.equal(video.confidence, "context");
  assert.ok(video.evidence.includes("url:list=RD"));

  const explicitMix = analyzeManualCandidate({
    hasMixUrl: true,
    hasStandaloneVideoEvidence: true,
    hasRdMarker: true
  });
  assert.equal(explicitMix.likely, true);
});

test("keeps user playlists named Mix as context without a system signal", () => {
  const namedPlaylist = analyzeManualCandidate({
    hasMixText: true,
    hasPlaylistMarker: true,
    hasNonRdPlaylistUrl: true
  });

  assert.equal(namedPlaylist.score, 25);
  assert.equal(namedPlaylist.likely, false);
  assert.equal(namedPlaylist.confidence, "context");
  assert.ok(namedPlaylist.evidence.includes("url:list=non-RD-context"));
});

test("sorts stronger and nearer manual candidates first", () => {
  const values = [
    {
      analysis: analyzeManualCandidate({ hasCollectionMarker: true }),
      viewportDistance: 10,
      rect: { x: 0, y: 0 }
    },
    {
      analysis: analyzeManualCandidate({ hasMixUrl: true }),
      viewportDistance: 100,
      rect: { x: 0, y: 0 }
    },
    {
      analysis: analyzeManualCandidate({ hasMixUrl: true }),
      viewportDistance: 20,
      rect: { x: 0, y: 0 }
    }
  ];

  values.sort(compareManualCandidates);

  assert.equal(values[0].viewportDistance, 20);
  assert.equal(values[1].viewportDistance, 100);
  assert.equal(values[2].analysis.confidence, "context");
});

test("uses a stable manual fingerprint independent of capture request order", () => {
  const snapshot = {
    links: [{
      videoId: "abc",
      listId: "RDabc"
    }],
    primaryLink: {
      url: "https://www.youtube.com/watch?v=abc&list=RDabc"
    }
  };

  const first = createManualCandidateFingerprint(
    snapshot,
    "recommendations",
    "https://www.youtube.com/"
  );
  const second = createManualCandidateFingerprint(
    structuredClone(snapshot),
    "recommendations",
    "https://www.youtube.com/"
  );

  assert.equal(first, "manual:recommendations:rd:abc:RDabc");
  assert.equal(second, first);
});

test("keeps editorial playlist context separate from an explicit radio action", () => {
  const link = { videoId: "song", listId: "RDCLAK5uy_example", startRadio: false };
  const snapshot = {
    links: [link],
    primaryLink: { url: "/playlist?list=RDCLAK5uy_example" }
  };
  const fingerprint = () => createManualCandidateFingerprint(
    snapshot, "search", "https://www.youtube.com/"
  );
  assert.equal(fingerprint(), "manual:search:/playlist?list=RDCLAK5uy_example");
  link.startRadio = true;
  assert.equal(fingerprint(), "manual:search:rd:song:RDCLAK5uy_example");
});

test("keeps duplicate placements distinct while each placement stays stable", () => {
  const snapshot = {
    links: [{ videoId: "abc", listId: "RDabc" }]
  };
  const first = createManualCandidateFingerprint(
    snapshot,
    "recommendations",
    "https://www.youtube.com/",
    "ytd-rich-item-renderer:nth-of-type(2)"
  );
  const firstRetry = createManualCandidateFingerprint(
    structuredClone(snapshot),
    "recommendations",
    "https://www.youtube.com/",
    "ytd-rich-item-renderer:nth-of-type(2)"
  );
  const duplicate = createManualCandidateFingerprint(
    snapshot,
    "recommendations",
    "https://www.youtube.com/",
    "ytd-rich-item-renderer:nth-of-type(9)"
  );

  assert.equal(firstRetry, first);
  assert.notEqual(duplicate, first);
  assert.match(first, /:placement:[0-9a-f]{16}$/);
});
