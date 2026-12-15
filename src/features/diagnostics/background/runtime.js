// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { summarizePage } from "./summary.js";
import {
  getBlockedEvents,
  getUrlCleanEvents,
  hasDiagnosticEvent,
  hasScanBatch,
  initializePageDiagnostics,
  normalizePageDiagnostics,
  recordBlockedEvent,
  recordCommunicationHealth,
  recordManualCapture,
  recordScan,
  recordUrlCleanEvent,
  recordUserIssue
} from "../core/model.js";
import {
  clearAllPageDiagnostics,
  clearPageDiagnostics,
  getPageDiagnostics,
  setPageDiagnostics
} from "./storage.js";

export async function initializeTabDiagnostics(tabId, context) {
  const current = await getPageDiagnostics(tabId);
  if (
    context?.session?.id &&
    current.session?.id === context.session.id
  ) {
    await setPageDiagnostics(tabId, current);
    return { accepted: false, duplicate: true, details: current };
  }

  let next = initializePageDiagnostics(context);
  const nextPageUrl = context?.page?.url || "";
  const transitionEvents = getUrlCleanEvents(current).filter(event => {
    const age = Date.now() - Date.parse(event.observedAt || "");
    if (!Number.isFinite(age) || age > 10000) return false;

    try {
      return new URL(event.cleanedUrl, current.page?.url || nextPageUrl).href ===
        new URL(nextPageUrl).href;
    } catch (_error) {
      return false;
    }
  });

  transitionEvents.reverse().forEach(event => {
    next = recordUrlCleanEvent(next, {
      ...event,
      carriedFromPageSessionId: event.pageSessionId || "",
      pageSessionId: next.session?.id || "",
      sequence: 0,
      transitionCarried: true
    });
  });

  await setPageDiagnostics(tabId, next);
  return { accepted: true, duplicate: false, details: next };
}

export async function addBlockedEvent(tabId, surface, event, deliveryHealth) {
  const stored = await getPageDiagnostics(tabId);
  const current = recordCommunicationHealth(stored, deliveryHealth);
  if (current.session?.id !== event?.pageSessionId) {
    return { accepted: false, stale: true, details: current };
  }
  if (hasDiagnosticEvent(current, event?.eventId)) {
    await setPageDiagnostics(tabId, current);
    return { accepted: false, duplicate: true, details: current };
  }
  const next = recordBlockedEvent(current, surface, event);

  await setPageDiagnostics(tabId, next);
  return { accepted: true, details: next };
}

export async function addUrlCleanEvent(tabId, event, deliveryHealth) {
  const stored = await getPageDiagnostics(tabId);
  const current = recordCommunicationHealth(stored, deliveryHealth);
  if (current.session?.id !== event?.pageSessionId) {
    return { accepted: false, stale: true, details: current };
  }
  if (hasDiagnosticEvent(current, event?.eventId)) {
    await setPageDiagnostics(tabId, current);
    return { accepted: false, duplicate: true, details: current };
  }
  const next = recordUrlCleanEvent(current, event);

  await setPageDiagnostics(tabId, next);
  return { accepted: true, details: next };
}

export async function addScan(
  tabId,
  pageSessionId,
  summary,
  candidates,
  deliveryHealth
) {
  const stored = await getPageDiagnostics(tabId);
  const current = recordCommunicationHealth(stored, deliveryHealth);
  if (current.session?.id !== pageSessionId) {
    return { accepted: false, stale: true, details: current };
  }
  if (hasScanBatch(current, summary?.batchId)) {
    await setPageDiagnostics(tabId, current);
    return { accepted: false, duplicate: true, details: current };
  }
  const next = recordScan(current, summary, candidates);

  await setPageDiagnostics(tabId, next);
  return { accepted: true, details: next };
}

export async function addUserIssue(tabId, issue, candidates = []) {
  const current = await getPageDiagnostics(tabId);
  if (
    issue?.pageSessionId &&
    current.session?.id !== issue.pageSessionId
  ) {
    return { accepted: false, stale: true, details: current };
  }
  const withCapture = issue?.type === "missed-visible-mix"
    ? recordManualCapture(current, issue.capture, candidates)
    : current;
  const retainedFingerprints = new Set(
    withCapture.unblockedCandidates.map(candidate => candidate.fingerprint)
  );
  const candidateFingerprints = issue?.type === "missed-visible-mix"
    ? candidates
      .map(candidate => candidate?.fingerprint)
      .filter(fingerprint => retainedFingerprints.has(fingerprint))
    : [];
  const capture = issue?.capture
    ? {
        ...issue.capture,
        summary: {
          ...(issue.capture.summary || {}),
          candidatesRetained: candidateFingerprints.length
        }
      }
    : null;
  const next = recordUserIssue(withCapture, {
    ...issue,
    candidateFingerprints,
    capture
  });

  await setPageDiagnostics(tabId, next);
  return { accepted: true, details: next };
}

export async function getPopupDiagnostics(tabId, view) {
  const details = await getPageDiagnostics(tabId);
  if (view === "popup") return summarizePage(details);

  return {
    diagnosticSchemaVersion: details.schemaVersion,
    diagnosticContext: {
      session: details.session,
      build: details.build,
      browser: details.browser,
      page: details.page,
      communication: details.communication
    },
    currentPageBlocked: details.count,
    currentPageBlockedPlacements: details.placements,
    currentPageBlockedBySurface: details.bySurface,
    currentPageBlockedByListId: details.byListId,
    currentPageBlockedItems: getBlockedEvents(details),
    currentPageUrlCleanEvents: getUrlCleanEvents(details),
    currentPageDiagnosticEvents: details.events,
    currentPageUnblockedCandidates: details.unblockedCandidates,
    currentPageUserIssues: details.userIssues,
    currentPageScanHealth: details.scanHealth,
    currentPageRetention: details.retention
  };
}

export function forgetTabDiagnostics(tabId) {
  return clearPageDiagnostics(tabId);
}

export function clearTabForLoading(tabId) {
  return clearPageDiagnostics(tabId);
}

export function clearAllDiagnostics() {
  return clearAllPageDiagnostics();
}

export function normalizeDiagnosticsForTest(value) {
  return normalizePageDiagnostics(value);
}
