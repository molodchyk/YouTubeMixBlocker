// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  connectLiveStats,
  getActiveTab,
  getMessage,
  getUiLanguage,
  isSupportedYouTubeTab,
  sendPopupMessage
} from "../../platform/chrome/popup.js";
import { localizeDocument } from "../../platform/dom/localization.js";
import { renderDiagnosticsPanel } from "../../features/diagnostics/popup/index.js";
import {
  renderStatsPanel
} from "../../features/stats/popup/index.js";
import { getPopupElements } from "./elements.js";
import { createDiagnosticActions } from "./diagnosticActions.js";
import { applyTheme, formatNumber } from "./view.js";

const elements = getPopupElements();
let activeTab = null;
let activeTabId = null;
let latestState = {};

function render(state) {
  latestState = state || {};
  elements.currentPagePanel.classList.toggle(
    "hidden",
    !isSupportedYouTubeTab(activeTab)
  );

  renderStatsPanel(latestState, elements, formatNumber, applyTheme);
  renderDiagnosticsPanel(latestState, elements, {
    getMessage,
    formatNumber,
    captureMessageKey: diagnosticActions.getCaptureMessageKey(),
    isCapturePending: diagnosticActions.isCapturePending(),
    onIssue: issue => diagnosticActions.markIssue(issue).catch(() => {})
  });
}

const diagnosticActions = createDiagnosticActions({
  elements,
  getContext: () => ({
    activeTab,
    activeTabId,
    latestState
  }),
  render
});

async function refresh() {
  activeTab = await getActiveTab();
  activeTabId = activeTab?.id || null;
  connectLiveStats(activeTabId, render);

  const state = await sendPopupMessage({
    type: "get-stats",
    tabId: activeTabId
  });

  if (!state?.ok) {
    elements.status.textContent = getMessage(
      "popupStatsUnavailable",
      "Stats unavailable"
    );
    return;
  }

  render(state);
}

async function updateSettings(settings) {
  const state = await sendPopupMessage({
    type: "update-settings",
    tabId: activeTabId,
    settings
  });
  if (state?.ok) render(state);
}

elements.showBadge.addEventListener("change", () => {
  updateSettings({ showBadge: elements.showBadge.checked });
});
elements.theme.addEventListener("change", () => {
  applyTheme(elements.theme.value);
  updateSettings({ theme: elements.theme.value });
});
elements.showDetailedCounters.addEventListener("change", () => {
  updateSettings({
    showDetailedCounters: elements.showDetailedCounters.checked
  });
});
elements.reportMissedMix.addEventListener("click", () => {
  diagnosticActions.captureMissedMix();
});
elements.copyPageLog.addEventListener("click", () => {
  diagnosticActions.copyPageLog().catch(() => {
    elements.copyPageLog.textContent = getMessage(
      "popupCopyFailed",
      "Copy failed"
    );
  });
});
elements.resetCounters.addEventListener("click", async () => {
  if (!window.confirm(getMessage(
    "popupResetConfirm",
    "Reset all YouTube Mix Blocker counters?"
  ))) return;

  const state = await sendPopupMessage({
    type: "reset-stats",
    tabId: activeTabId
  });
  if (state?.ok) render(state);
});

localizeDocument({ getMessage, uiLanguage: getUiLanguage() });
refresh();
