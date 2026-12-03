// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  getDeliveryHealth,
  getRuntimeBuild,
  getUILanguage,
  sendRuntimeMessage
} from "../../../platform/chrome/runtime.js";

export const DIAGNOSTIC_SCHEMA_VERSION = 2;

const pageState = {
  sessionId: "",
  startedAt: "",
  navigationSequence: 0,
  eventSequence: 0,
  scanSequence: 0
};
const pendingScan = {
  summary: null,
  candidates: new Map(),
  timer: null,
  pageSessionId: "",
  droppedCandidateRecords: 0
};
const MAX_PENDING_CANDIDATES = 100;
const MAX_FULL_CANDIDATES_PER_BATCH = 20;
const MAX_SCAN_MESSAGE_BYTES = 180000;

function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function getBrowser() {
  const userAgentData = navigator.userAgentData;

  return {
    userAgent: String(navigator.userAgent || "").slice(0, 500),
    platform: String(
      userAgentData?.platform ||
      navigator.platform ||
      ""
    ).slice(0, 120),
    mobile: Boolean(userAgentData?.mobile),
    brands: Array.isArray(userAgentData?.brands)
      ? userAgentData.brands.slice(0, 8).map(brand => ({
          brand: String(brand.brand || "").slice(0, 80),
          version: String(brand.version || "").slice(0, 40)
        }))
      : []
  };
}

function getRoute() {
  if (window.location.pathname === "/") return "home";
  if (window.location.pathname === "/results") return "search";
  if (window.location.pathname === "/watch") return "watch";
  if (window.location.pathname.startsWith("/shorts/")) return "shorts";

  return "other";
}

export function getDiagnosticPage() {
  return {
    url: String(window.location.href).slice(0, 1000),
    title: String(document.title || "").slice(0, 240),
    route: getRoute(),
    pathname: String(window.location.pathname || "").slice(0, 300),
    documentLanguage: String(document.documentElement.lang || "").slice(0, 40),
    uiLanguage: getUILanguage().slice(0, 40),
    readyState: document.readyState,
    viewport: {
      width: Math.round(window.innerWidth || 0),
      height: Math.round(window.innerHeight || 0),
      devicePixelRatio: Number(window.devicePixelRatio || 1)
    }
  };
}

export function startDiagnosticPageSession(reason) {
  if (pendingScan.timer) window.clearTimeout(pendingScan.timer);
  pendingScan.summary = null;
  pendingScan.candidates.clear();
  pendingScan.timer = null;
  pendingScan.pageSessionId = "";
  pendingScan.droppedCandidateRecords = 0;

  pageState.sessionId = createId();
  pageState.startedAt = new Date().toISOString();
  pageState.navigationSequence += 1;
  pageState.eventSequence = 0;
  pageState.scanSequence = 0;

  return {
    schemaVersion: DIAGNOSTIC_SCHEMA_VERSION,
    session: {
      id: pageState.sessionId,
      startedAt: pageState.startedAt,
      navigationSequence: pageState.navigationSequence,
      reason: String(reason || "navigation").slice(0, 80)
    },
    build: getRuntimeBuild(),
    browser: getBrowser(),
    page: getDiagnosticPage(),
    communication: getDeliveryHealth()
  };
}

export function getDiagnosticEventMeta(type) {
  pageState.eventSequence += 1;

  return {
    schemaVersion: DIAGNOSTIC_SCHEMA_VERSION,
    eventId: `${pageState.sessionId}:${pageState.eventSequence}`,
    sequence: pageState.eventSequence,
    type,
    observedAt: new Date().toISOString(),
    pageSessionId: pageState.sessionId,
    page: getDiagnosticPage()
  };
}

export function getDiagnosticSessionId() {
  return pageState.sessionId;
}

function mergeScanSummary(current, next) {
  const merged = current || {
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
    lastScanAt: ""
  };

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
    merged[key] += Number(next?.[key]) || 0;
  }

  merged.lastScanAt = new Date().toISOString();
  return merged;
}

function compactCandidate(candidate) {
  return {
    fingerprint: candidate.fingerprint,
    outcome: candidate.outcome,
    reason: candidate.reason,
    observedAt: candidate.observedAt,
    surface: candidate.surface,
    evidence: candidate.evidence,
    evidenceCompacted: true
  };
}

function createCandidateBatch(candidates) {
  const output = [];
  let bytes = 2;
  let fullCount = 0;
  let compacted = 0;

  candidates.forEach(candidate => {
    let value = candidate;
    let serialized = JSON.stringify(value);

    if (
      fullCount >= MAX_FULL_CANDIDATES_PER_BATCH ||
      bytes + serialized.length > MAX_SCAN_MESSAGE_BYTES
    ) {
      value = compactCandidate(candidate);
      serialized = JSON.stringify(value);
      compacted += 1;
    } else {
      fullCount += 1;
    }

    output.push(value);
    bytes += serialized.length + 1;
  });

  return { output, compacted };
}

function flushScan() {
  pendingScan.timer = null;
  if (!pendingScan.summary) return;

  const batch = createCandidateBatch(
    Array.from(pendingScan.candidates.values())
  );
  pendingScan.summary.candidateRecordsDropped +=
    pendingScan.droppedCandidateRecords;
  pendingScan.summary.candidateEvidenceCompacted += batch.compacted;
  pageState.scanSequence += 1;
  pendingScan.summary.batchId =
    `${pendingScan.pageSessionId}:scan:${pageState.scanSequence}`;

  sendRuntimeMessage({
    type: "diagnostic-scan",
    pageSessionId: pendingScan.pageSessionId,
    summary: pendingScan.summary,
    candidates: batch.output
  });

  pendingScan.summary = null;
  pendingScan.candidates.clear();
  pendingScan.pageSessionId = "";
  pendingScan.droppedCandidateRecords = 0;
}

export function queueScanDiagnostics(summary, candidates = []) {
  pendingScan.summary = mergeScanSummary(pendingScan.summary, summary);
  pendingScan.pageSessionId = pageState.sessionId;

  candidates.forEach(candidate => {
    const key = candidate.fingerprint || candidate.url || JSON.stringify(candidate);
    if (
      pendingScan.candidates.has(key) ||
      pendingScan.candidates.size < MAX_PENDING_CANDIDATES
    ) {
      pendingScan.candidates.set(key, candidate);
    } else {
      pendingScan.droppedCandidateRecords += 1;
    }
  });

  if (!pendingScan.timer) {
    pendingScan.timer = window.setTimeout(flushScan, 500);
  }
}
