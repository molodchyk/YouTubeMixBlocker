// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_DIAGNOSTIC_EVENTS,
  getBlockedEvents,
  initializePageDiagnostics,
  normalizePageDiagnostics,
  recordBlockedEvent,
  recordManualCapture,
  recordScan,
  recordUrlCleanEvent,
  recordUserIssue
} from "./model.js";
import {
  enforceDiagnosticRetention,
  MAX_DIAGNOSTIC_BYTES
} from "./retention.js";

function createContext() {
  return {
    schemaVersion: 2,
    session: { id: "session-1", startedAt: "2026-07-26T00:00:00.000Z" },
    build: { version: "1.5.3", versionName: "1.5.3+build" },
    browser: { platform: "Windows" },
    page: { url: "https://www.youtube.com/", route: "home" }
  };
}

function createBlockedEvent(index = 1) {
  return {
    eventId: `session-1:${index}`,
    sequence: index,
    type: "card-blocked",
    observedAt: `2026-07-26T00:00:${String(index).padStart(2, "0")}.000Z`,
    listId: `RD${index}`,
    videoId: `video-${index}`,
    label: `Mix ${index}`,
    decision: {
      rule: "rd-playlist-url",
      targetResolution: "known-youtube-renderer",
      action: "remove-renderer"
    }
  };
}

test("initializes a restart-safe page diagnostic record", () => {
  const details = initializePageDiagnostics(createContext());

  assert.equal(details.schemaVersion, 2);
  assert.equal(details.session.id, "session-1");
  assert.equal(details.count, 0);
  assert.equal(details.retention.eventLimit, MAX_DIAGNOSTIC_EVENTS);
});

test("migrates legacy detailed items into blocked events", () => {
  const migrated = normalizePageDiagnostics({
    count: 1,
    items: [{ listId: "RDlegacy", label: "Mix" }]
  });

  assert.equal(getBlockedEvents(migrated).length, 1);
  assert.equal(getBlockedEvents(migrated)[0].type, "card-blocked");
});

test("records decisions and reports explicit retention loss", () => {
  let details = initializePageDiagnostics(createContext());

  for (let index = 1; index <= MAX_DIAGNOSTIC_EVENTS + 5; index++) {
    details = recordBlockedEvent(
      details,
      "recommendations",
      createBlockedEvent(index)
    );
  }

  assert.equal(details.placements, MAX_DIAGNOSTIC_EVENTS + 5);
  assert.equal(details.events.length, MAX_DIAGNOSTIC_EVENTS);
  assert.equal(details.retention.totalEvents, MAX_DIAGNOSTIC_EVENTS + 5);
  assert.equal(details.retention.droppedEvents, 5);
});

test("retains URL cleaning decisions and item-specific assessments", () => {
  let details = initializePageDiagnostics(createContext());
  const blocked = createBlockedEvent();

  details = recordBlockedEvent(details, "recommendations", blocked);
  details = recordUrlCleanEvent(details, {
    eventId: "session-1:2",
    type: "url-cleaned",
    originalUrl: "https://www.youtube.com/watch?v=a&list=RDa",
    cleanedUrl: "https://www.youtube.com/watch?v=a"
  });
  details = recordUserIssue(details, {
    id: "issue-1",
    type: "incorrectly-blocked",
    targetEventId: blocked.eventId,
    createdAt: "2026-07-26T00:01:00.000Z"
  });

  const marked = details.events.find(event => event.eventId === blocked.eventId);
  assert.equal(marked.userAssessment, "incorrectly-blocked");
  assert.equal(details.userIssues[0].targetEventId, blocked.eventId);
  assert.ok(details.events.some(event => event.type === "url-cleaned"));
  assert.ok(details.events.some(event => event.type === "user-issue"));
});

test("retains the exact blocked event targeted at the count limit", () => {
  let details = initializePageDiagnostics(createContext());

  for (let index = 1; index <= MAX_DIAGNOSTIC_EVENTS; index += 1) {
    details = recordBlockedEvent(
      details,
      "recommendations",
      createBlockedEvent(index)
    );
  }
  const targetEventId = createBlockedEvent(1).eventId;

  details = recordUserIssue(details, {
    id: "issue-oldest-event",
    type: "incorrectly-blocked",
    targetEventId,
    pageSessionId: "session-1",
    createdAt: "2026-07-26T00:10:00.000Z"
  });

  const target = details.events.find(event => event.eventId === targetEventId);
  assert.ok(target);
  assert.equal(target.userAssessment, "incorrectly-blocked");
  assert.equal(details.events.length, MAX_DIAGNOSTIC_EVENTS);
});

test("reduces unreferenced evidence before a marked target at the byte limit", () => {
  let details = initializePageDiagnostics(createContext());
  const makeLargeEvent = (eventId, nodes) => ({
    eventId,
    type: "card-blocked",
    observedAt: "2026-07-26T00:00:00.000Z",
    card: {
      title: eventId,
      structure: {
        format: "bounded-element-tree-v1",
        nodes: Array.from({ length: nodes }, () => ({
          tag: "div",
          text: "x".repeat(1500)
        }))
      }
    }
  });

  details.events = [
    makeLargeEvent("new-unreferenced", 100),
    makeLargeEvent("marked-target", 40)
  ];
  details.userIssues = [{
    id: "issue-byte-target",
    type: "incorrectly-blocked",
    targetEventId: "marked-target"
  }];
  details.retention.totalEvents = 2;
  details = enforceDiagnosticRetention(details);

  const target = details.events.find(event => event.eventId === "marked-target");
  const unreferenced = details.events.find(
    event => event.eventId === "new-unreferenced"
  );
  assert.ok(target?.card?.structure?.nodes?.length > 0);
  assert.equal(unreferenced?.card?.structure?.nodes, undefined);
  assert.ok(
    new TextEncoder().encode(JSON.stringify(details)).byteLength <=
      MAX_DIAGNOSTIC_BYTES
  );
});

test("aggregates scan health and deduplicates potential candidates", () => {
  let details = initializePageDiagnostics(createContext());
  const candidate = {
    fingerprint: "candidate-1",
    observedAt: "2026-07-26T00:00:00.000Z",
    outcome: "potential-mix-not-blocked"
  };

  details = recordScan(
    details,
    { scanPasses: 1, linksInspected: 20, standaloneRdLinks: 2, potentialUnblocked: 1 },
    [candidate]
  );
  details = recordScan(
    details,
    { scanPasses: 1, linksInspected: 10, standaloneRdLinks: 3, potentialUnblocked: 1 },
    [{ ...candidate, observedAt: "2026-07-26T00:00:01.000Z" }]
  );

  assert.equal(details.scanHealth.scanPasses, 2);
  assert.equal(details.scanHealth.linksInspected, 30);
  assert.equal(details.scanHealth.standaloneRdLinks, 5);
  assert.equal(details.unblockedCandidates.length, 1);
  assert.equal(details.unblockedCandidates[0].seenCount, 2);
});

test("retains manual and high-score evidence ahead of passive context", () => {
  let details = initializePageDiagnostics(createContext());
  const candidates = Array.from({ length: 25 }, (_, index) => ({
    fingerprint: `passive-${index}`,
    observedAt: "2026-07-26T00:00:00.000Z",
    outcome: "potential-mix-not-blocked",
    score: index === 0 ? 900 : 0
  }));

  details = recordScan(details, {}, candidates);
  details = recordManualCapture(details, {
    requestId: "capture-priority",
    status: "captured"
  }, [{
    fingerprint: "manual-context",
    captureRequestId: "capture-priority",
    observedAt: "2026-07-26T00:00:01.000Z",
    outcome: "manual-visible-card-context",
    score: 1
  }]);

  const fingerprints = details.unblockedCandidates
    .map(candidate => candidate.fingerprint);
  assert.equal(details.unblockedCandidates.length, 20);
  assert.ok(fingerprints.includes("passive-0"));
  assert.ok(fingerprints.includes("manual-context"));
  assert.ok(!fingerprints.includes("passive-1"));
});

test("stores a manual capture and its exact issue fingerprints", () => {
  let details = initializePageDiagnostics(createContext());

  details = recordScan(details, {}, [{
    fingerprint: "older-passive-candidate",
    observedAt: "2026-07-26T00:00:00.000Z"
  }]);
  details = recordManualCapture(details, {
    status: "captured",
    capturedAt: "2026-07-26T00:02:00.000Z",
    summary: {
      likelyCandidates: 1,
      candidatesOmitted: 2
    }
  }, [{
    fingerprint: "manual-candidate",
    observedAt: "2026-07-26T00:02:00.000Z"
  }]);
  details = recordUserIssue(details, {
    id: "issue-manual",
    type: "missed-visible-mix",
    createdAt: "2026-07-26T00:02:00.000Z",
    candidateFingerprints: ["manual-candidate"],
    capture: {
      status: "captured",
      summary: { candidatesRetained: 1 }
    }
  });

  assert.deepEqual(
    details.userIssues[0].candidateFingerprints,
    ["manual-candidate"]
  );
  assert.equal(details.userIssues[0].capture.status, "captured");
  assert.equal(details.scanHealth.manualCaptures, 1);
  assert.equal(details.scanHealth.manualLikelyCandidates, 1);
  assert.equal(details.scanHealth.manualCandidatesOmitted, 2);
  assert.equal(details.unblockedCandidates.length, 2);
});

test("records every placement while keeping unique list totals separate", () => {
  let details = initializePageDiagnostics(createContext());
  const first = createBlockedEvent(1);
  const second = {
    ...createBlockedEvent(2),
    listId: first.listId,
    videoId: first.videoId
  };

  details = recordBlockedEvent(details, "recommendations", first);
  details = recordBlockedEvent(details, "recommendations", second);

  assert.equal(details.placements, 2);
  assert.equal(details.count, 1);
  assert.equal(details.byListId[first.listId].count, 2);
  assert.equal(getBlockedEvents(details).length, 2);
});

test("enforces a byte budget and reports evidence compaction or loss", () => {
  let details = initializePageDiagnostics(createContext());

  for (let index = 1; index <= 20; index++) {
    const event = createBlockedEvent(index);
    event.card = {
      text: "x".repeat(1500),
      links: Array.from({ length: 16 }, (_, linkIndex) => ({
        url: `https://www.youtube.com/watch?v=${index}-${linkIndex}`,
        text: "y".repeat(500)
      })),
      structure: {
        format: "bounded-element-tree-v1",
        capturedNodes: 80,
        nodes: Array.from({ length: 80 }, (_, nodeIndex) => ({
          tag: "div",
          text: `${nodeIndex}-${"z".repeat(500)}`
        }))
      }
    };
    details = recordBlockedEvent(details, "recommendations", event);
  }

  const bytes = new TextEncoder().encode(JSON.stringify(details)).byteLength;
  assert.ok(bytes <= MAX_DIAGNOSTIC_BYTES);
  assert.ok(
    details.retention.compactedForByteBudget > 0 ||
    details.retention.droppedForByteBudget > 0
  );
  assert.ok(details.retention.approximateBytes <= MAX_DIAGNOSTIC_BYTES);
});

test("keeps issue references exact while enforcing pathological budgets", () => {
  let details = initializePageDiagnostics(createContext());
  const fingerprints = Array.from({ length: 12 }, (_, index) => (
    `manual-${index}-${"f".repeat(950)}`
  ));
  const makeIssue = index => ({
    id: `issue-${index}`,
    type: "missed-visible-mix",
    candidateFingerprints: [...fingerprints],
    capture: {
      requestId: `capture-${index}`,
      status: "captured",
      summary: Object.fromEntries(
        Array.from({ length: 40 }, (_, summaryIndex) => [
          `metric-${summaryIndex}`,
          "s".repeat(1500)
        ])
      )
    }
  });

  details.unblockedCandidates = fingerprints.map((fingerprint, index) => ({
    fingerprint,
    captureRequestId: `capture-${index}`,
    outcome: "manual-likely-missed-mix",
    score: 100 - index
  }));
  details.userIssues = Array.from({ length: 20 }, (_, index) => (
    makeIssue(index)
  ));
  details.events = details.userIssues.map((issue, index) => ({
    eventId: issue.id,
    sequence: index + 1,
    type: "user-issue",
    issue: structuredClone(issue)
  }));
  details.browser = {
    userAgent: "u".repeat(300000),
    platform: "p".repeat(300000),
    brands: Array.from({ length: 100 }, () => ({
      brand: "b".repeat(1500),
      version: "v".repeat(1500)
    }))
  };
  details.byListId = Object.fromEntries(
    Array.from({ length: 100 }, (_, index) => [
      `RD${index}`,
      {
        count: 1,
        surfaces: { recommendations: 1 },
        labels: Array.from({ length: 5 }, () => "l".repeat(1500))
      }
    ])
  );
  details.retention.totalEvents = details.events.length;
  details.retention.totalUniqueCandidates = fingerprints.length;
  details.retention.totalUniqueListIds = 100;
  details = enforceDiagnosticRetention(details);

  const retained = new Set(
    details.unblockedCandidates.map(candidate => candidate.fingerprint)
  );
  const assertReconciled = issue => {
    const expected = fingerprints.filter(fingerprint => retained.has(fingerprint));
    assert.deepEqual(issue.candidateFingerprints, expected);
    assert.equal(issue.capture.summary.candidatesRetained, expected.length);
  };
  details.userIssues.forEach(assertReconciled);
  details.events
    .filter(event => event.issue)
    .forEach(event => assertReconciled(event.issue));

  const bytes = new TextEncoder().encode(JSON.stringify(details)).byteLength;
  assert.ok(bytes <= MAX_DIAGNOSTIC_BYTES);
  assert.equal(details.retention.approximateBytes, bytes);
  assert.equal(details.schemaVersion, 2);
});

test("reports candidate records omitted before persistent retention", () => {
  let details = initializePageDiagnostics(createContext());

  details = recordScan(details, {
    scanPasses: 1,
    potentialUnblocked: 125,
    candidateRecordsDropped: 25,
    candidateEvidenceCompacted: 80
  }, Array.from({ length: 100 }, (_, index) => ({
    fingerprint: `candidate-${index}`,
    observedAt: "2026-07-26T00:00:00.000Z"
  })));

  assert.equal(details.scanHealth.potentialUnblocked, 125);
  assert.equal(details.scanHealth.candidateRecordsDropped, 25);
  assert.equal(details.scanHealth.candidateEvidenceCompacted, 80);
  assert.equal(details.retention.droppedCandidateRecords, 25);
  assert.equal(details.retention.totalUniqueCandidates, 100);
  assert.equal(details.unblockedCandidates.length, 20);
  assert.equal(details.retention.droppedCandidates, 80);
});
