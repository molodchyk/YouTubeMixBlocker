// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  boundedText,
  compactCandidate,
  compactEvent,
  compactIssue,
  summarizeCandidate,
  summarizeEvent
} from "./retentionEvidence.js";
import {
  candidatePriority,
  compactAggregates,
  compactContext,
  getEventEvidenceReductionOrder,
  lowestPriorityCandidateIndex,
  lowestPriorityEventIndex,
  reconcileIssueCandidateReferences,
  retainReferencedEvents,
  retainBestCandidates
} from "./retentionPolicy.js";

export const MAX_DIAGNOSTIC_EVENTS = 40;
export const MAX_UNBLOCKED_CANDIDATES = 20;
export const MAX_USER_ISSUES = 20;
export const MAX_LIST_SUMMARIES = 100;
export const MAX_DIAGNOSTIC_BYTES = 180000;

const BYTE_TARGET = MAX_DIAGNOSTIC_BYTES - 64;
const DIAGNOSTIC_KEYS = new Set([
  "schemaVersion",
  "session",
  "build",
  "browser",
  "page",
  "communication",
  "count",
  "placements",
  "bySurface",
  "byListId",
  "events",
  "recentScanBatchIds",
  "unblockedCandidates",
  "userIssues",
  "scanHealth",
  "retention"
]);

export function createRetentionState() {
  return {
    eventLimit: MAX_DIAGNOSTIC_EVENTS,
    totalEvents: 0,
    droppedEvents: 0,
    candidateLimit: MAX_UNBLOCKED_CANDIDATES,
    totalUniqueCandidates: 0,
    droppedCandidates: 0,
    droppedCandidateRecords: 0,
    listSummaryLimit: MAX_LIST_SUMMARIES,
    totalUniqueListIds: 0,
    droppedListSummaries: 0,
    byteLimit: MAX_DIAGNOSTIC_BYTES,
    approximateBytes: 0,
    compactedForByteBudget: 0,
    droppedForByteBudget: 0
  };
}

function serializedBytes(value) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

function updateDerivedRetention(details) {
  const retention = details.retention;

  retention.droppedEvents = Math.max(
    retention.droppedEvents || 0,
    Math.max(0, retention.totalEvents - details.events.length)
  );
  retention.droppedCandidates = Math.max(
    retention.droppedCandidates || 0,
    Math.max(
      0,
      retention.totalUniqueCandidates - details.unblockedCandidates.length
    )
  );
  retention.droppedListSummaries = Math.max(
    retention.droppedListSummaries || 0,
    Math.max(
      0,
      retention.totalUniqueListIds - Object.keys(details.byListId).length
    )
  );
}

function setApproximateBytes(details) {
  details.retention.approximateBytes = 0;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const bytes = serializedBytes(details);
    if (details.retention.approximateBytes === bytes) return bytes;
    details.retention.approximateBytes = bytes;
  }
  return serializedBytes(details);
}

function removeUnknownTopLevelKeys(details) {
  Object.keys(details).forEach(key => {
    if (!DIAGNOSTIC_KEYS.has(key)) delete details[key];
  });
}

function compactListSummaries(details) {
  details.byListId = Object.fromEntries(
    Object.entries(details.byListId).map(([listId, summary]) => [
      listId,
      {
        count: Number(summary?.count) || 0,
        surfaces: summary?.surfaces || {},
        labels: Array.isArray(summary?.labels)
          ? summary.labels.slice(0, 1).map(value => boundedText(value, 160))
          : []
      }
    ])
  );
}

function dropLastListSummary(details) {
  const entries = Object.entries(details.byListId);
  entries.pop();
  details.byListId = Object.fromEntries(entries);
}

export function enforceDiagnosticRetention(details) {
  const next = details;
  const retention = next.retention;

  removeUnknownTopLevelKeys(next);
  next.userIssues = next.userIssues.slice(0, MAX_USER_ISSUES);
  next.events = retainReferencedEvents(
    next.events,
    next.userIssues,
    MAX_DIAGNOSTIC_EVENTS
  );
  next.unblockedCandidates = retainBestCandidates(
    next.unblockedCandidates,
    MAX_UNBLOCKED_CANDIDATES
  );
  next.byListId = Object.fromEntries(
    Object.entries(next.byListId).slice(0, MAX_LIST_SUMMARIES)
  );
  updateDerivedRetention(next);
  reconcileIssueCandidateReferences(next);
  retention.approximateBytes = 0;
  let bytes = serializedBytes(next);

  const eventReductionOrder = getEventEvidenceReductionOrder(
    next.events,
    next.userIssues
  );
  for (const index of eventReductionOrder) {
    if (bytes <= BYTE_TARGET) break;
    if (compactEvent(next.events[index])) {
      retention.compactedForByteBudget += 1;
      bytes = serializedBytes(next);
    }
  }

  const candidateOrder = next.unblockedCandidates
    .map((candidate, index) => ({
      index,
      priority: candidatePriority(candidate, index)
    }))
    .sort((left, right) => left.priority - right.priority);
  for (const item of candidateOrder) {
    if (bytes <= BYTE_TARGET) break;
    if (compactCandidate(next.unblockedCandidates[item.index])) {
      retention.compactedForByteBudget += 1;
      bytes = serializedBytes(next);
    }
  }

  if (bytes > BYTE_TARGET) {
    compactContext(next);
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }

  for (const index of eventReductionOrder) {
    if (bytes <= BYTE_TARGET) break;
    next.events[index] = summarizeEvent(
      next.events[index],
      MAX_UNBLOCKED_CANDIDATES
    );
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }

  for (const item of candidateOrder) {
    if (bytes <= BYTE_TARGET) break;
    next.unblockedCandidates[item.index] = summarizeCandidate(
      next.unblockedCandidates[item.index]
    );
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }

  while (
    bytes > BYTE_TARGET &&
    next.unblockedCandidates.length > 0
  ) {
    const index = lowestPriorityCandidateIndex(next.unblockedCandidates);
    next.unblockedCandidates.splice(index, 1);
    retention.droppedForByteBudget += 1;
    reconcileIssueCandidateReferences(next);
    bytes = serializedBytes(next);
  }

  if (bytes > BYTE_TARGET) {
    next.userIssues = next.userIssues.map(issue => (
      compactIssue(issue, MAX_UNBLOCKED_CANDIDATES)
    ));
    next.events = next.events.map(event => (
      event?.issue
        ? {
            ...event,
            issue: compactIssue(event.issue, MAX_UNBLOCKED_CANDIDATES)
          }
        : event
    ));
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }

  while (bytes > BYTE_TARGET && next.userIssues.length > 1) {
    next.userIssues.pop();
    retention.droppedForByteBudget += 1;
    bytes = serializedBytes(next);
  }

  if (bytes > BYTE_TARGET) {
    compactListSummaries(next);
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  while (bytes > BYTE_TARGET && Object.keys(next.byListId).length > 0) {
    dropLastListSummary(next);
    retention.droppedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  while (bytes > BYTE_TARGET && next.events.length > 1) {
    const index = lowestPriorityEventIndex(next.events, next.userIssues);
    next.events.splice(index, 1);
    retention.droppedForByteBudget += 1;
    bytes = serializedBytes(next);
  }

  if (bytes > BYTE_TARGET && next.events.length === 1) {
    next.events[0] = summarizeEvent(
      next.events[0],
      MAX_UNBLOCKED_CANDIDATES
    );
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  if (bytes > BYTE_TARGET) {
    next.recentScanBatchIds = next.recentScanBatchIds.slice(-10);
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }

  if (bytes > BYTE_TARGET) {
    next.events = [];
    next.userIssues = [];
    next.byListId = {};
    next.unblockedCandidates = [];
    next.recentScanBatchIds = [];
    compactContext(next);
    compactAggregates(next, Object.keys(createRetentionState()));
    retention.droppedForByteBudget += 1;
  }

  reconcileIssueCandidateReferences(next);
  updateDerivedRetention(next);
  const finalBytes = setApproximateBytes(next);

  if (finalBytes > MAX_DIAGNOSTIC_BYTES) {
    next.session = null;
    next.build = null;
    next.browser = null;
    next.page = null;
    next.communication = {};
    next.bySurface = {};
    next.scanHealth = {};
    retention.droppedForByteBudget += 1;
    setApproximateBytes(next);
  }
  return next;
}
