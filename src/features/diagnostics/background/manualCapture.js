// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { sanitizeDiagnosticValue } from "../core/model.js";
import { canonicalizeDiagnosticPageUrl } from "../core/pageIdentity.js";
import { addUserIssue, getPopupDiagnostics } from "./runtime.js";

const RESPONSE_LIMIT_BYTES = 180000;
const RESPONSE_STATUSES = new Set(["captured", "empty", "stale"]);
export const CAPTURE_SEND_TIMEOUT_MS = 3000;

function encodedBytes(value) {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).byteLength;
  } catch (_error) {
    return Number.POSITIVE_INFINITY;
  }
}

function matchesExpectedPageUrl(value, request) {
  return canonicalizeDiagnosticPageUrl(value) ===
    canonicalizeDiagnosticPageUrl(request.expectedPageUrl);
}

function staleResult() {
  return { accepted: false, stale: true, captureStatus: "stale" };
}

function getSessionId(state) {
  return state?.diagnosticContext?.session?.id || "";
}

function findCaptureIssue(state, requestId) {
  return state?.currentPageUserIssues?.find(issue => (
    issue?.type === "missed-visible-mix" &&
    issue.capture?.requestId === requestId
  ));
}

function inspectRequestState(state, request) {
  if (
    getSessionId(state) !== request.expectedPageSessionId ||
    !matchesExpectedPageUrl(
      state?.diagnosticContext?.page?.url,
      request
    )
  ) {
    return staleResult();
  }
  if (findCaptureIssue(state, request.requestId)) {
    return {
      accepted: false,
      duplicate: true,
      captureStatus: "duplicate"
    };
  }
  return { ready: true };
}

export function isValidCaptureResponse(response, request) {
  if (
    !response ||
    typeof response !== "object" ||
    response.schemaVersion !== 2 ||
    response.requestId !== request.requestId ||
    response.pageSessionId !== request.expectedPageSessionId ||
    !matchesExpectedPageUrl(response.page?.url, request) ||
    !RESPONSE_STATUSES.has(response.status) ||
    !Array.isArray(response.candidates) ||
    response.candidates.length > 20 ||
    encodedBytes(response) > RESPONSE_LIMIT_BYTES
  ) {
    return false;
  }

  return response.candidates.every(candidate => (
    candidate &&
    typeof candidate === "object" &&
    typeof candidate.fingerprint === "string" &&
    candidate.fingerprint.length > 0 &&
    candidate.fingerprint.length <= 1000
  ));
}

function createFailedCapture(request, status, error = "") {
  return {
    schemaVersion: 2,
    requestId: request.requestId,
    status,
    capturedAt: new Date().toISOString(),
    page: null,
    summary: {
      candidatesCaptured: 0,
      candidatesRetained: 0
    },
    error: String(error || "").slice(0, 300)
  };
}

function withTimeout(task, timeoutMs) {
  let timerId;
  const timeout = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(`Content capture timed out after ${timeoutMs} ms.`));
    }, timeoutMs);
  });

  return Promise.race([Promise.resolve().then(task), timeout])
    .finally(() => clearTimeout(timerId));
}

async function requestContentCapture(tabId, request, dependencies) {
  const getTab = dependencies.getTab ||
    (id => chrome.tabs.get(id));
  const sendMessage = dependencies.sendMessage ||
    ((id, message, options) => chrome.tabs.sendMessage(id, message, options));
  const timeoutMs = Number.isFinite(dependencies.sendTimeoutMs)
    ? Math.max(1, dependencies.sendTimeoutMs)
    : CAPTURE_SEND_TIMEOUT_MS;

  let tab;
  try {
    tab = await getTab(tabId);
  } catch (error) {
    return {
      captureStatus: "unavailable",
      capture: createFailedCapture(request, "unavailable", error?.message),
      candidates: []
    };
  }
  if (!matchesExpectedPageUrl(tab?.url, request)) return staleResult();

  let response;
  try {
    response = await withTimeout(() => sendMessage(tabId, {
      type: "capture-visible-mix-evidence",
      schemaVersion: 2,
      requestId: request.requestId,
      expectedPageSessionId: request.expectedPageSessionId,
      expectedPageUrl: request.expectedPageUrl
    }, { frameId: 0 }), timeoutMs);
  } catch (error) {
    return {
      captureStatus: "unavailable",
      capture: createFailedCapture(request, "unavailable", error?.message),
      candidates: []
    };
  }

  if (response?.status === "stale") return staleResult();
  if (!isValidCaptureResponse(response, request)) {
    return {
      captureStatus: "invalid-response",
      capture: createFailedCapture(
        request,
        "invalid-response",
        "Content capture response failed validation."
      ),
      candidates: []
    };
  }

  const safeResponse = sanitizeDiagnosticValue(response);
  return {
    captureStatus: safeResponse.status,
    capture: {
      schemaVersion: safeResponse.schemaVersion,
      requestId: safeResponse.requestId,
      status: safeResponse.status,
      capturedAt: safeResponse.capturedAt,
      page: safeResponse.page,
      summary: safeResponse.summary
    },
    candidates: safeResponse.candidates
  };
}

async function persistCapture(tabId, request, attempt, addIssue) {
  const issue = {
    id: `issue-${Date.now()}-${request.requestId}`.slice(0, 240),
    type: "missed-visible-mix",
    targetEventId: "",
    pageSessionId: request.expectedPageSessionId,
    createdAt: request.createdAt,
    capture: sanitizeDiagnosticValue(attempt.capture)
  };
  const persisted = await addIssue(
    tabId,
    issue,
    sanitizeDiagnosticValue(attempt.candidates || [])
  );

  return { ...persisted, captureStatus: attempt.captureStatus };
}

async function commitCapture(tabId, request, attempt, dependencies) {
  const getDiagnostics = dependencies.getDiagnostics || getPopupDiagnostics;
  const addIssue = dependencies.addIssue || addUserIssue;
  const current = await getDiagnostics(tabId);
  const inspection = inspectRequestState(current, request);

  if (!inspection.ready) return inspection;
  if (attempt.stale) return staleResult();
  return persistCapture(tabId, request, attempt, addIssue);
}

function reconcileResult(result, state, request, tab) {
  if (
    getSessionId(state) !== request.expectedPageSessionId ||
    !matchesExpectedPageUrl(
      state?.diagnosticContext?.page?.url,
      request
    ) ||
    !matchesExpectedPageUrl(tab?.url, request)
  ) {
    return staleResult();
  }
  if (
    (result.accepted || result.duplicate) &&
    !findCaptureIssue(state, request.requestId)
  ) {
    return staleResult();
  }
  return result;
}

export async function captureMissedMixIssue(
  tabId,
  request,
  dependencies = {}
) {
  const runMutation = dependencies.runMutation;
  const getState = dependencies.getState;
  const getDiagnostics = dependencies.getDiagnostics || getPopupDiagnostics;

  if (typeof runMutation !== "function" || typeof getState !== "function") {
    throw new TypeError("Manual capture requires queue and state adapters.");
  }

  let result = await runMutation(async () => {
    const current = await getDiagnostics(tabId);
    return inspectRequestState(current, request);
  });

  if (result.ready) {
    const attempt = await requestContentCapture(tabId, request, dependencies);
    result = await runMutation(() => (
      commitCapture(tabId, request, attempt, dependencies)
    ));
  }

  const state = await getState();
  const getTab = dependencies.getTab || (id => chrome.tabs.get(id));
  let tab = null;
  try {
    tab = await getTab(tabId);
  } catch (_error) {
    tab = null;
  }
  return {
    ...reconcileResult(result, state, request, tab),
    state
  };
}
