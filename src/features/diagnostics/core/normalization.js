// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  createRetentionState,
  enforceDiagnosticRetention
} from "./retention.js";
import {
  cloneDiagnosticValue,
  sanitizeDiagnosticValue
} from "./sanitize.js";
import { DIAGNOSTIC_SCHEMA_VERSION } from "./schema.js";

export function createSurfaceCounts() {
  return {
    recommendations: 0,
    search: 0,
    watchSidebar: 0,
    endScreen: 0
  };
}

export function createDefaultPageDiagnostics() {
  return {
    schemaVersion: DIAGNOSTIC_SCHEMA_VERSION,
    session: null,
    build: null,
    browser: null,
    page: null,
    communication: {
      attempts: 0,
      failures: 0,
      lastAttemptAt: "",
      lastSuccessAt: "",
      lastErrorAt: "",
      lastError: ""
    },
    count: 0,
    placements: 0,
    bySurface: createSurfaceCounts(),
    byListId: {},
    events: [],
    recentScanBatchIds: [],
    unblockedCandidates: [],
    userIssues: [],
    scanHealth: {
      scanPasses: 0,
      linksInspected: 0,
      rdLinksSeen: 0,
      standaloneRdLinks: 0,
      blocked: 0,
      alreadyBlocked: 0,
      unresolved: 0,
      potentialUnblocked: 0,
      candidateRecordsDropped: 0,
      candidateEvidenceCompacted: 0,
      mutationBatches: 0,
      mutationsObserved: 0,
      rootsQueued: 0,
      rootsCoalesced: 0,
      rootsSkipped: 0,
      rootsScanned: 0,
      rootsDisconnected: 0,
      rootsIrrelevantAtFlush: 0,
      recycledRenderersRestored: 0,
      lastScanAt: "",
      manualCaptures: 0,
      manualCandidatesCaptured: 0,
      manualCandidatesOmitted: 0,
      manualLikelyCandidates: 0,
      manualEmptyCaptures: 0,
      manualCaptureFailures: 0,
      lastManualCaptureAt: ""
    },
    retention: createRetentionState()
  };
}

function getSourceEvents(details) {
  if (Array.isArray(details.events)) return details.events;
  if (!Array.isArray(details.items)) return [];

  return details.items.map(item => ({
    ...item,
    type: item.type || "card-blocked"
  }));
}

export function normalizePageDiagnostics(value) {
  const defaults = createDefaultPageDiagnostics();
  const raw = value && typeof value === "object" ? value : {};
  const details = sanitizeDiagnosticValue(raw);
  const events = getSourceEvents(details);
  const candidates = Array.isArray(details.unblockedCandidates)
    ? details.unblockedCandidates
    : [];
  const issues = Array.isArray(details.userIssues)
    ? details.userIssues
    : [];
  const byListId = details.byListId || {};
  const rawEvents = Array.isArray(raw.events)
    ? raw.events
    : Array.isArray(raw.items) ? raw.items : [];
  const rawCandidates = Array.isArray(raw.unblockedCandidates)
    ? raw.unblockedCandidates
    : [];
  const rawListCount = raw.byListId && typeof raw.byListId === "object"
    ? Object.keys(raw.byListId).length
    : 0;

  return enforceDiagnosticRetention({
    ...defaults,
    ...cloneDiagnosticValue(details),
    schemaVersion: DIAGNOSTIC_SCHEMA_VERSION,
    count: Math.max(
      Number(details.count) || 0,
      Object.keys(byListId).length,
      rawListCount
    ),
    bySurface: {
      ...defaults.bySurface,
      ...(details.bySurface || {})
    },
    byListId: cloneDiagnosticValue(byListId),
    events: cloneDiagnosticValue(events),
    recentScanBatchIds: Array.isArray(details.recentScanBatchIds)
      ? details.recentScanBatchIds.slice(-100)
      : [],
    unblockedCandidates: cloneDiagnosticValue(candidates),
    userIssues: cloneDiagnosticValue(issues),
    scanHealth: {
      ...defaults.scanHealth,
      ...(details.scanHealth || {})
    },
    retention: {
      ...defaults.retention,
      ...(details.retention || {}),
      totalEvents: Math.max(
        Number(details.retention?.totalEvents) || 0,
        rawEvents.length
      ),
      totalUniqueCandidates: Math.max(
        Number(details.retention?.totalUniqueCandidates) || 0,
        rawCandidates.length
      ),
      totalUniqueListIds: Math.max(
        Number(details.retention?.totalUniqueListIds) || 0,
        Number(details.count) || 0,
        rawListCount
      )
    }
  });
}
