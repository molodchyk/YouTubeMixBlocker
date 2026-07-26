// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";

function createSessionStorage() {
  const values = {};

  return {
    async get(keys) {
      if (keys == null) return structuredClone(values);
      const names = Array.isArray(keys) ? keys : [keys];
      return Object.fromEntries(
        names
          .filter(name => Object.hasOwn(values, name))
          .map(name => [name, structuredClone(values[name])])
      );
    },
    async set(items) {
      Object.assign(values, structuredClone(items));
    },
    async remove(keys) {
      const names = Array.isArray(keys) ? keys : [keys];
      names.forEach(name => delete values[name]);
    }
  };
}

test("attaches only the current manual capture candidates to its issue", async () => {
  globalThis.chrome = {
    storage: { session: createSessionStorage() }
  };
  const runtime = await import(`./runtime.js?capture=${Date.now()}`);
  const tabId = 71;

  await runtime.initializeTabDiagnostics(tabId, {
    session: {
      id: "session-71",
      startedAt: "2026-07-26T08:00:00.000Z"
    },
    page: { url: "https://www.youtube.com/" }
  });
  await runtime.addScan(tabId, "session-71", {
    batchId: "scan-old",
    potentialUnblocked: 1
  }, [{
    fingerprint: "older-passive-candidate",
    observedAt: "2026-07-26T08:00:01.000Z"
  }], {});
  await runtime.addUserIssue(tabId, {
    id: "issue-capture",
    type: "missed-visible-mix",
    pageSessionId: "session-71",
    createdAt: "2026-07-26T08:01:00.000Z",
    capture: {
      requestId: "capture-71",
      status: "captured",
      capturedAt: "2026-07-26T08:01:00.000Z",
      summary: { candidatesCaptured: 1 }
    }
  }, [{
    fingerprint: "manual-candidate",
    observedAt: "2026-07-26T08:01:00.000Z"
  }]);

  const state = await runtime.getPopupDiagnostics(tabId);
  assert.deepEqual(
    state.currentPageUserIssues[0].candidateFingerprints,
    ["manual-candidate"]
  );
  assert.equal(
    state.currentPageUserIssues[0].capture.summary.candidatesRetained,
    1
  );
  assert.deepEqual(
    state.currentPageUnblockedCandidates.map(item => item.fingerprint),
    ["older-passive-candidate", "manual-candidate"]
  );
});

test("returns manual issue references reconciled to retained evidence", async () => {
  globalThis.chrome = {
    storage: { session: createSessionStorage() }
  };
  const runtime = await import(`./runtime.js?budget=${Date.now()}`);
  const tabId = 72;
  const candidates = Array.from({ length: 12 }, (_, index) => ({
    fingerprint: `manual-${index}-${"f".repeat(900)}`,
    captureRequestId: "capture-72",
    observedAt: "2026-07-26T08:02:00.000Z",
    outcome: index < 2
      ? "manual-likely-missed-mix"
      : "manual-visible-card-context",
    score: 100 - index,
    card: {
      text: "t".repeat(1500),
      links: Array.from({ length: 8 }, () => ({
        url: `https://www.youtube.com/watch?v=${"v".repeat(500)}`,
        text: "l".repeat(500)
      })),
      structure: {
        format: "bounded-element-tree-v1",
        nodes: Array.from({ length: 40 }, () => ({
          tag: "div",
          text: "n".repeat(500)
        }))
      }
    }
  }));

  await runtime.initializeTabDiagnostics(tabId, {
    session: {
      id: "session-72",
      startedAt: "2026-07-26T08:00:00.000Z"
    },
    page: { url: "https://www.youtube.com/" }
  });
  const result = await runtime.addUserIssue(tabId, {
    id: "issue-budget",
    type: "missed-visible-mix",
    pageSessionId: "session-72",
    createdAt: "2026-07-26T08:02:00.000Z",
    capture: {
      requestId: "capture-72",
      status: "captured",
      capturedAt: "2026-07-26T08:02:00.000Z",
      summary: { candidatesCaptured: candidates.length }
    }
  }, candidates);

  const issue = result.details.userIssues[0];
  const retained = new Set(
    result.details.unblockedCandidates.map(candidate => candidate.fingerprint)
  );
  const expected = candidates
    .map(candidate => candidate.fingerprint)
    .filter(fingerprint => retained.has(fingerprint));

  assert.deepEqual(issue.candidateFingerprints, expected);
  assert.equal(issue.capture.summary.candidatesRetained, expected.length);
  assert.ok(
    new TextEncoder().encode(JSON.stringify(result.details)).byteLength <=
      180000
  );
});
