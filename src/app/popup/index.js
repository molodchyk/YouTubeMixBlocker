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
import { sizeTouchControls } from "../../platform/dom/touchControls.js";
import { connectBlockingSettingsShortcut } from "../../features/blocking-settings/popup/shortcut.js";
import { renderDiagnosticsPanel } from "../../features/diagnostics/popup/index.js";
import { renderStatsPanel } from "../../features/stats/popup/index.js";
import { getPopupElements } from "./elements.js";
import { connectPopupPreferences } from "./preferences.js";
import { connectSiteAction } from "./siteAction.js";
import { createDiagnosticActions } from "./diagnosticActions.js";
import { applyTheme, formatNumber, renderPopupStatus } from "./view.js";

sizeTouchControls();
const elements = getPopupElements();
let activeTabId = null;
let latestState = {};
let pausedUntil = 0;
let preset = "";
let statsUnavailable = false;
const siteAction = connectSiteAction({
  button: document.getElementById("siteAction"),
  label: document.getElementById("siteActionLabel"),
  siteName: document.getElementById("siteName"),
  settings: document.querySelector(".settings-drawer .settings"),
  getMessage,
  changed: renderStatus,
  close: () => window.close()
});

function renderStatus() {
  const active = siteAction.render(latestState.diagnosticContext?.session?.id) &&
    isSupportedYouTubeTab(siteAction.tab);
  elements.currentPagePanel.classList.toggle("hidden", !active);
  renderPopupStatus(elements, { active, pausedUntil, statsUnavailable, preset }, getMessage);
}

function render(state) {
  latestState = state || {};
  statsUnavailable = false;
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
    activeTab: siteAction.tab,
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
  const activeTab = await getActiveTab();
  activeTabId = activeTab?.id ?? null;
  await siteAction.initialize(activeTab);
  connectLiveStats(activeTabId, render);

  const state = await sendPopupMessage({
    type: "get-stats",
    view: "popup",
    tabId: activeTabId
  });

  if (!state?.ok) {
    showStatsUnavailable();
    return;
  }

  render(state);
}

connectPopupPreferences({
  elements, applyTheme, getMessage, render,
  getTabId: () => activeTabId,
  send: sendPopupMessage,
  restore: () => renderStatsPanel(latestState, elements, formatNumber, applyTheme)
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

localizeDocument({ getMessage, uiLanguage: getUiLanguage() });
connectBlockingSettingsShortcut({
  button: document.getElementById("openBlockingSettings"),
  presets: document.getElementById("quickPresets"),
  mode: document.getElementById("blockingMode"),
  pauseButton: document.getElementById("pauseBlocking"),
  pauseControls: document.getElementById("pauseControls"),
  pauseOptions: document.getElementById("pauseOptions"),
  timedButton: document.getElementById("pauseFor15Minutes"),
  pauseError: document.getElementById("pauseError"),
  onPauseChanged: (deadline, currentPreset) => {
    pausedUntil = deadline;
    preset = currentPreset;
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
