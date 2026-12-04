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
import { connectBlockingSettingsShortcut } from "../../features/blocking-settings/popup/shortcut.js";
import { renderDiagnosticsPanel } from "../../features/diagnostics/popup/index.js";
import { renderStatsPanel } from "../../features/stats/popup/index.js";
import { getPopupElements } from "./elements.js";
import { createDiagnosticActions } from "./diagnosticActions.js";
import { applyTheme, formatNumber, renderPopupStatus } from "./view.js";

const elements = getPopupElements();
let activeTab = null;
let activeTabId = null;
let latestState = {};
let pausedUntil = 0;
let statsUnavailable = false;

function renderStatus() {
  const active = isSupportedYouTubeTab(activeTab) &&
    Boolean(latestState.diagnosticContext?.session?.id);
  renderPopupStatus(elements, { active, pausedUntil, statsUnavailable }, getMessage);
}

function render(state) {
  latestState = state || {};
  statsUnavailable = false;
  elements.currentPagePanel.classList.toggle("hidden", !isSupportedYouTubeTab(activeTab));
  renderStatus();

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

function showStatsUnavailable() {
  statsUnavailable = true;
  renderStatus();
}

async function refresh() {
  activeTab = await getActiveTab();
  activeTabId = activeTab?.id || null;
  connectLiveStats(activeTabId, render);

  const state = await sendPopupMessage({
    type: "get-stats",
    tabId: activeTabId
  });

  if (!state?.ok) {
    showStatsUnavailable();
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
connectBlockingSettingsShortcut({
  button: document.getElementById("openBlockingSettings"),
  mode: document.getElementById("blockingMode"),
  pauseButton: document.getElementById("pauseBlocking"),
  pauseControls: document.getElementById("pauseControls"),
  pauseOptions: document.getElementById("pauseOptions"),
  timedButton: document.getElementById("pauseFor15Minutes"),
  pauseError: document.getElementById("pauseError"),
  onPauseChanged: deadline => {
    pausedUntil = deadline;
    renderStatus();
  }
});
const feedbackAddress = elements.feedbackAddress.textContent;
const feedbackSubject = encodeURIComponent(
  getMessage("popupFeedbackEmailSubject", "YouTube Mix Blocker feedback", ["YouTube Mix Blocker"])
);
const feedbackPrompt = encodeURIComponent(getMessage("popupFeedbackEmailBody"));
const feedbackDraft = encodeURIComponent(
  `mailto:${feedbackAddress}?subject=${feedbackSubject}&body=${feedbackPrompt}`
);
elements.feedbackGmail.href = `https://mail.google.com/mail/?extsrc=mailto&url=${feedbackDraft}`;
elements.feedbackOutlook.href = `https://outlook.office.com/mail/deeplink/compose?mailtouri=${feedbackDraft}`;
refresh().catch(showStatsUnavailable);
