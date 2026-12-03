// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  createDefaultPageDiagnostics,
  createSurfaceCounts,
  normalizePageDiagnostics
} from "./normalization.js";
import {
  enforceDiagnosticRetention,
  MAX_DIAGNOSTIC_EVENTS,
  MAX_LIST_SUMMARIES,
  MAX_UNBLOCKED_CANDIDATES
} from "./retention.js";
import { sanitizeDiagnosticValue } from "./sanitize.js";
import { DIAGNOSTIC_SCHEMA_VERSION } from "./schema.js";

export {
  createDefaultPageDiagnostics,
  DIAGNOSTIC_SCHEMA_VERSION,
  MAX_DIAGNOSTIC_EVENTS,
  MAX_UNBLOCKED_CANDIDATES,
  normalizePageDiagnostics,
  sanitizeDiagnosticValue
};

const surfaceNames = Object.keys(createSurfaceCounts());

export function initializePageDiagnostics(context) {
  const details = createDefaultPageDiagnostics();
  const safeContext = sanitizeDiagnosticValue(context || {});

  details.session = safeContext.session || null;
  details.build = safeContext.build || null;
  details.browser = safeContext.browser || null;
  details.page = safeContext.page || null;
  details.communication = {
    ...details.communication,
    ...(safeContext.communication || {})
  };
  return details;
}

function appendEvent(details, event) {
  const next = normalizePageDiagnostics(details);
  const safeEvent = {
    ...sanitizeDiagnosticValue(event || {}),
    storageSequence: next.retention.totalEvents + 1
  };

  next.events = [safeEvent, ...next.events];
  next.retention.totalEvents += 1;
  return next;
}

function normalizeSurface(surface) {
  return surfaceNames.includes(surface) ? surface : "recommendations";
}

export function recordBlockedEvent(details, surface, event) {
  const safeSurface = normalizeSurface(surface);
  const safeEvent = {
    ...sanitizeDiagnosticValue(event || {}),
    type: "card-blocked",
    surface: safeSurface
  };
  const next = appendEvent(details, safeEvent);
  const listKey = safeEvent.listId || safeEvent.url || "unknown";
  const hasListSummary = Object.hasOwn(next.byListId, listKey);
  const previous = next.byListId[listKey] || {
    count: 0,
    surfaces: {},
    labels: []
  };
  const label = String(safeEvent.label || "").slice(0, 160);

  next.placements += 1;
  next.bySurface[safeSurface] += 1;
  if (hasListSummary || Object.keys(next.byListId).length < MAX_LIST_SUMMARIES) {
    next.byListId[listKey] = {
      count: previous.count + 1,
      surfaces: {
        ...previous.surfaces,
        [safeSurface]: (previous.surfaces[safeSurface] || 0) + 1
      },
      labels: label && !previous.labels.includes(label)
        ? [...previous.labels, label].slice(0, 5)
        : previous.labels
    };
  }
  if (!hasListSummary) next.count += 1;
  next.retention.totalUniqueListIds = Math.max(
    next.retention.totalUniqueListIds,
    next.count
  );
  return enforceDiagnosticRetention(next);
}

export function recordUrlCleanEvent(details, event) {
  return enforceDiagnosticRetention(appendEvent(details, {
    ...sanitizeDiagnosticValue(event || {}),
    type: "url-cleaned"
  }));
}

function mergeCandidates(current, incoming) {
  const candidates = new Map(
    current.map(candidate => [candidate.fingerprint, candidate])
  );

  incoming.forEach(candidate => {
    const safe = sanitizeDiagnosticValue(candidate);
    const fingerprint = String(
      safe.fingerprint ||
      safe.triggerLink?.url ||
      safe.card?.primaryLink?.url ||
      JSON.stringify(safe)
    ).slice(0, 1000);
    const previous = candidates.get(fingerprint);

    candidates.set(fingerprint, {
      ...safe,
      fingerprint,
      firstSeenAt: previous?.firstSeenAt || safe.observedAt || "",
      lastSeenAt: safe.observedAt || previous?.lastSeenAt || "",
      seenCount: (previous?.seenCount || 0) + 1
    });
  });

  return Array.from(candidates.values());
}

export function recordScan(details, summary, candidates) {
  const next = normalizePageDiagnostics(details);
  const batchId = String(summary?.batchId || "").slice(0, 240);

  if (batchId && next.recentScanBatchIds.includes(batchId)) return next;

  for (const key of [
    "scanPasses",
    "linksInspected",
    "rdLinksSeen",
    "standaloneRdLinks",
    "blocked",
    "alreadyBlocked",
    "unresolved",
    "potentialUnblocked",
    "candidateRecordsDropped",
    "candidateEvidenceCompacted",
    "mutationBatches",
    "mutationsObserved",
    "rootsQueued",
    "rootsCoalesced",
    "rootsSkipped",
    "rootsScanned",
    "rootsDisconnected",
    "rootsIrrelevantAtFlush",
    "recycledRenderersRestored"
  ]) {
    next.scanHealth[key] += Number(summary?.[key]) || 0;
  }
  next.scanHealth.lastScanAt = String(summary?.lastScanAt || "").slice(0, 40);

  const merged = mergeCandidates(
    next.unblockedCandidates,
    Array.isArray(candidates) ? candidates : []
  );
  next.retention.totalUniqueCandidates = merged.length +
    next.retention.droppedCandidates;
  next.unblockedCandidates = merged;
  next.retention.droppedCandidateRecords +=
    Number(summary?.candidateRecordsDropped) || 0;
  if (batchId) {
    next.recentScanBatchIds = [...next.recentScanBatchIds, batchId].slice(-100);
  }
  return enforceDiagnosticRetention(next);
}

export function recordManualCapture(details, capture, candidates) {
  const next = normalizePageDiagnostics(details);
  const safeCapture = sanitizeDiagnosticValue(capture || {});
  const safeCandidates = Array.isArray(candidates) ? candidates : [];
  const merged = mergeCandidates(next.unblockedCandidates, safeCandidates);
  const status = String(safeCapture.status || "failed");
  const summary = safeCapture.summary || {};

  next.retention.totalUniqueCandidates = merged.length +
    next.retention.droppedCandidates;
  next.unblockedCandidates = merged;
  next.scanHealth.manualCaptures += 1;
  next.scanHealth.manualCandidatesCaptured += safeCandidates.length;
  next.scanHealth.manualCandidatesOmitted +=
    Number(summary.candidatesOmitted) || 0;
  next.scanHealth.manualLikelyCandidates +=
    Number(summary.likelyCandidates) || 0;
  if (status === "empty") next.scanHealth.manualEmptyCaptures += 1;
  if (!["captured", "empty"].includes(status)) {
    next.scanHealth.manualCaptureFailures += 1;
  }
  next.scanHealth.lastManualCaptureAt = String(
    safeCapture.capturedAt || ""
  ).slice(0, 40);
  return enforceDiagnosticRetention(next);
}

export function hasScanBatch(details, batchId) {
  return Boolean(batchId) &&
    normalizePageDiagnostics(details).recentScanBatchIds.includes(batchId);
}

export function recordUserIssue(details, issue) {
  const current = normalizePageDiagnostics(details);
  const safeIssue = sanitizeDiagnosticValue({
    id: issue?.id || `issue-${Date.now()}`,
    type: issue?.type || "unknown",
    targetEventId: issue?.targetEventId || "",
    pageSessionId: issue?.pageSessionId || "",
    createdAt: issue?.createdAt || new Date().toISOString(),
    candidateFingerprints: issue?.candidateFingerprints || [],
    capture: issue?.capture || null
  });
  const sequence = Math.max(
    0,
    ...current.events.map(event => Number(event.sequence) || 0)
  ) + 1;
  const next = appendEvent(current, {
    eventId: safeIssue.id,
    sequence,
    type: "user-issue",
    observedAt: safeIssue.createdAt,
    issue: safeIssue
  });

  next.userIssues = [safeIssue, ...next.userIssues].slice(0, 20);
  next.events = next.events.map(event => (
    event.eventId && event.eventId === safeIssue.targetEventId
      ? { ...event, userAssessment: safeIssue.type }
      : event
  ));
  return enforceDiagnosticRetention(next);
}

export function recordCommunicationHealth(details, health) {
  const next = normalizePageDiagnostics(details);

  next.communication = {
    ...next.communication,
    ...sanitizeDiagnosticValue(health || {})
  };
  return enforceDiagnosticRetention(next);
}

export function hasDiagnosticEvent(details, eventId) {
  if (!eventId) return false;
  return normalizePageDiagnostics(details).events.some(event => (
    event.eventId === eventId
  ));
}

export function getBlockedEvents(details) {
  return normalizePageDiagnostics(details).events
    .filter(event => event.type === "card-blocked");
}

export function getUrlCleanEvents(details) {
  return normalizePageDiagnostics(details).events
    .filter(event => event.type === "url-cleaned");
}
