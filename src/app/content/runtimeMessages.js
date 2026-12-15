// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { getDiagnosticSessionId } from "../../features/diagnostics/content/index.js";
import { canonicalizeDiagnosticPageUrl } from "../../features/diagnostics/index.js";
import { captureManualMissedMix } from "../../features/mix-blocking/content/index.js";

function isCaptureRequest(message) {
  return message?.type === "capture-visible-mix-evidence" &&
    message.schemaVersion === 2 &&
    typeof message.requestId === "string" &&
    message.requestId.length > 0 &&
    message.requestId.length <= 120 &&
    typeof message.expectedPageSessionId === "string" &&
    message.expectedPageSessionId.length > 0 &&
    message.expectedPageSessionId.length <= 120 &&
    typeof message.expectedPageUrl === "string" &&
    message.expectedPageUrl.length > 0 &&
    message.expectedPageUrl.length <= 1000 &&
    Boolean(canonicalizeDiagnosticPageUrl(message.expectedPageUrl));
}

function createStaleResponse(message) {
  return {
    schemaVersion: 2,
    requestId: message.requestId,
    pageSessionId: getDiagnosticSessionId(),
    status: "stale",
    capturedAt: new Date().toISOString(),
    summary: {},
    candidates: []
  };
}

export function registerContentRuntimeMessages({ onReset }) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id) return false;

    if (message?.type === "get-page-session") {
      sendResponse({ sessionId: getDiagnosticSessionId() });
      return false;
    }

    if (message?.type === "reset-page-diagnostics") {
      onReset();
      return false;
    }

    if (!isCaptureRequest(message)) return false;

    const sessionBefore = getDiagnosticSessionId();
    const pageBefore = canonicalizeDiagnosticPageUrl(window.location.href);
    const expectedPageUrl = canonicalizeDiagnosticPageUrl(
      message.expectedPageUrl
    );
    if (
      sessionBefore !== message.expectedPageSessionId ||
      pageBefore !== expectedPageUrl
    ) {
      sendResponse(createStaleResponse(message));
      return false;
    }

    const result = captureManualMissedMix({
      requestId: message.requestId,
      pageSessionId: sessionBefore
    });
    if (
      getDiagnosticSessionId() !== sessionBefore ||
      canonicalizeDiagnosticPageUrl(window.location.href) !== pageBefore
    ) {
      sendResponse(createStaleResponse(message));
      return false;
    }

    sendResponse(result);
    return false;
  });
}
