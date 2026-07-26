// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { fitCaptureBudget } from "./capture.js";

test("drops already-compacted candidates when the response remains too large", () => {
  const result = {
    status: "captured",
    summary: {
      candidatesCaptured: 2,
      candidatesOmitted: 0,
      evidenceCompacted: 2,
      encodedBytes: 0
    },
    candidates: [0, 1].map(index => ({
      fingerprint: `manual:${index}`,
      evidenceCompacted: true,
      payload: "x".repeat(90000),
      card: {
        text: "",
        links: [],
        structure: {
          nodes: [{ tag: "div" }],
          capturedNodes: 1
        }
      }
    }))
  };

  fitCaptureBudget(result);

  assert.equal(result.status, "captured");
  assert.equal(result.candidates.length, 1);
  assert.equal(result.summary.candidatesOmitted, 1);
  assert.ok(result.summary.encodedBytes <= 160000);
});

test("includes the encoded-size field itself in the response byte cap", () => {
  const result = {
    status: "captured",
    summary: {
      candidatesCaptured: 1,
      candidatesOmitted: 0,
      evidenceCompacted: 1,
      encodedBytes: 0
    },
    candidates: [{
      fingerprint: "manual:edge",
      evidenceCompacted: true,
      payload: "x".repeat(159711),
      card: null
    }]
  };

  fitCaptureBudget(result);

  const bytes = new TextEncoder().encode(JSON.stringify(result)).byteLength;
  assert.equal(result.summary.encodedBytes, bytes);
  assert.ok(bytes <= 160000);
});
