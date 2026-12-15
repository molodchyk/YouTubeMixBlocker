// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  getManifest,
  getMessage,
  sendPopupMessage
} from "../../platform/chrome/popup.js";
import { writePageLogToClipboard } from "../../features/diagnostics/popup/index.js";

function createRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function createDiagnosticActions({
  elements,
  getContext,
  render
}) {
  let capturePromise = null;
  let captureMessageKey = "";
  let capturedState = null;
  let copyResetTimer = null;
  const pendingIssues = new Set();

  async function markIssue(issue) {
    const context = getContext();
    const sessionId = context.latestState.diagnosticContext?.session?.id;
    if (!sessionId) return showCaptureMessage("popupCaptureUnavailable");
    const request = sendPopupMessage({
      type: "mark-diagnostic-issue",
      view: "popup",
      tabId: context.activeTabId,
      issue: {
        ...issue,
        pageSessionId: sessionId
      }
    }).catch(() => null);
    pendingIssues.add(request);
    try {
      const state = await request;
      if (state?.stale || sessionId !== getContext().latestState.diagnosticContext?.session?.id ||
          (state?.ok && sessionId !== state.diagnosticContext?.session?.id)) {
        return showCaptureMessage("popupPageChangedRetry");
      }
      if (!state?.ok) return showCaptureMessage("blockingSaveError");
      captureMessageKey = "";
      render(state);
    } finally {
      pendingIssues.delete(request);
    }
  }

  function showCaptureMessage(key) {
    captureMessageKey = key;
    elements.manualCaptureStatus.textContent = getMessage(key);
    elements.manualCaptureStatus.classList.remove("hidden");
    elements.reportMissedMix.disabled = false;
  }

  async function performCapture() {
    const context = getContext();
    const expectedPageSessionId =
      context.latestState.diagnosticContext?.session?.id || "";
    const expectedPageUrl =
      context.latestState.diagnosticContext?.page?.url || "";

    captureMessageKey = "";
    capturedState = null;
    if (!context.activeTabId || !expectedPageSessionId || !expectedPageUrl) {
      showCaptureMessage("popupCaptureUnavailable");
      return;
    }

    elements.reportMissedMix.disabled = true;
    elements.copyPageLog.disabled = true;
    elements.manualCaptureStatus.textContent = getMessage(
      "popupCapturingEvidence"
    );
    elements.manualCaptureStatus.classList.remove("hidden");

    try {
      const state = await sendPopupMessage({
        type: "capture-missed-visible-mix",
        tabId: context.activeTabId,
        requestId: createRequestId(),
        expectedPageSessionId,
        expectedPageUrl,
        createdAt: new Date().toISOString()
      });

      if (state?.ok && (state.diagnosticContext?.session?.id !== expectedPageSessionId ||
          getContext().latestState.diagnosticContext?.session?.id !== expectedPageSessionId)) {
        showCaptureMessage("popupPageChangedRetry");
      } else if (state?.ok && state?.diagnosticContext) {
        captureMessageKey = "";
        capturedState = state;
      } else {
        showCaptureMessage(
          state?.stale ? "popupPageChangedRetry" : "popupCaptureFailed"
        );
      }
    } catch (_error) {
      showCaptureMessage("popupCaptureUnavailable");
    } finally {
      elements.copyPageLog.disabled = false;
    }
  }

  function captureMissedMix() {
    if (!capturePromise) {
      capturePromise = performCapture().finally(() => {
        capturePromise = null;
        if (capturedState) {
          const state = capturedState;
          capturedState = null;
          render(state);
        } else if (captureMessageKey) {
          showCaptureMessage(captureMessageKey);
        }
      });
    }
    return capturePromise;
  }

  async function copyPageLog() {
    const started = getContext();
    const sessionId = started.latestState.diagnosticContext?.session?.id;
    if (!sessionId) return showCaptureMessage("popupCaptureUnavailable");
    if (capturePromise) await capturePromise;
    await Promise.all(pendingIssues);

    const refreshed = await sendPopupMessage({
      type: "get-stats",
      tabId: started.activeTabId
    });
    if (!refreshed?.ok) throw new Error("Page report unavailable");
    const context = getContext();
    if (started.activeTabId !== context.activeTabId ||
        sessionId !== context.latestState.diagnosticContext?.session?.id ||
        sessionId !== refreshed.diagnosticContext?.session?.id) {
      return showCaptureMessage("popupPageChangedRetry");
    }
    render(refreshed);

    await writePageLogToClipboard({
      state: refreshed,
      activeTab: context.activeTab,
      manifest: getManifest()
    });
    const originalLabel = getMessage("popupCopyPageLog", "Copy page log");

    elements.copyPageLog.textContent = getMessage("popupCopied", "Copied");
    window.clearTimeout(copyResetTimer);
    copyResetTimer = window.setTimeout(() => {
      elements.copyPageLog.textContent = originalLabel;
    }, 1400);
  }

  return {
    captureMissedMix,
    copyPageLog,
    getCaptureMessageKey: () => captureMessageKey,
    isCapturePending: () => Boolean(capturePromise),
    markIssue
  };
}
