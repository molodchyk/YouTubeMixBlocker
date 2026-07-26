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

  async function markIssue(issue) {
    const context = getContext();
    const state = await sendPopupMessage({
      type: "mark-diagnostic-issue",
      tabId: context.activeTabId,
      issue: {
        ...issue,
        pageSessionId: context.latestState.diagnosticContext?.session?.id || ""
      }
    });

    if (state?.ok) render(state);
  }

  function showCaptureMessage(key) {
    captureMessageKey = key;
    elements.manualCaptureStatus.textContent = getMessage(key);
    elements.manualCaptureStatus.classList.remove("hidden");
    elements.reportMissedMix.disabled = false;
    elements.reportMissedMix.textContent = getMessage("popupMarkMissed");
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
    elements.reportMissedMix.textContent = getMessage("popupCapturingEvidence");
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

      if (state?.ok && state?.diagnosticContext) {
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
    if (capturePromise) await capturePromise;

    let context = getContext();
    const refreshed = await sendPopupMessage({
      type: "get-stats",
      tabId: context.activeTabId
    });
    if (refreshed?.ok) {
      render(refreshed);
      context = getContext();
    }

    await writePageLogToClipboard({
      state: context.latestState,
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
