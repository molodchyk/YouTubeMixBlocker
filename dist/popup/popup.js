// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

// src/platform/chrome/popup.js
async function getActiveTab() {
  const tabs = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });
  return tabs[0] || null;
}
function sendPopupMessage(message) {
  return chrome.runtime.sendMessage(message);
}
function getManifest() {
  return chrome.runtime.getManifest();
}
function getMessage(key, fallback = "") {
  return chrome.i18n.getMessage(key) || fallback || key;
}
function getUiLanguage() {
  return chrome.i18n.getUILanguage?.() || "en";
}
function isSupportedYouTubeTab(tab) {
  try {
    const url = new URL(tab?.url || "");
    return ["http:", "https:"].includes(url.protocol) && url.hostname === "www.youtube.com";
  } catch (_error) {
    return false;
  }
}
function connectLiveStats(tabId, onMessage) {
  if (!Number.isInteger(tabId)) return null;
  const port = chrome.runtime.connect({ name: "popup-live" });
  port.onMessage.addListener((message) => {
    if (message?.type === "stats-changed" && message.tabId === tabId) {
      onMessage(message);
    }
  });
  port.postMessage({ type: "subscribe-stats", tabId });
  return port;
}

// src/platform/dom/localization.js
var rtlLanguages = /* @__PURE__ */ new Set(["ar", "fa", "he", "iw", "ur"]);
function localizeDocument({ getMessage: getMessage2, uiLanguage }) {
  const language = String(uiLanguage || "en").replace(/_/g, "-");
  const baseLanguage = language.split("-")[0].toLowerCase();
  document.documentElement.lang = language;
  document.documentElement.dir = rtlLanguages.has(baseLanguage) ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const message = getMessage2(element.dataset.i18n);
    if (message) element.textContent = message;
  });
  document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
    const message = getMessage2(element.dataset.i18nAriaLabel);
    if (message) element.setAttribute("aria-label", message);
  });
}

// src/features/diagnostics/popup/model.js
function boundedText(value, limit) {
  return String(value || "").slice(0, limit);
}
function createBoundedActiveTab(activeTab2) {
  if (!activeTab2) return null;
  return {
    title: boundedText(activeTab2.title, 240),
    url: boundedText(activeTab2.url, 1e3)
  };
}
function createPageLog({
  state,
  activeTab: activeTab2,
  manifest,
  createdAt = (/* @__PURE__ */ new Date()).toISOString()
}) {
  const safeState = state || {};
  const context = safeState.diagnosticContext || {};
  const byListId = safeState.currentPageBlockedByListId || {};
  const bySurface = safeState.currentPageBlockedBySurface || {};
  const events = Array.isArray(safeState.currentPageDiagnosticEvents) ? [...safeState.currentPageDiagnosticEvents] : [];
  events.sort((left, right) => {
    const leftStorageSequence = Number(left.storageSequence) || 0;
    const rightStorageSequence = Number(right.storageSequence) || 0;
    if (leftStorageSequence !== rightStorageSequence) {
      return leftStorageSequence - rightStorageSequence;
    }
    const leftSequence = Number(left.sequence) || 0;
    const rightSequence = Number(right.sequence) || 0;
    if (leftSequence !== rightSequence) return leftSequence - rightSequence;
    return String(left.observedAt || "").localeCompare(String(right.observedAt || ""));
  });
  return {
    schemaVersion: safeState.diagnosticSchemaVersion || 2,
    createdAt,
    extension: context.build || {
      version: manifest?.version || "",
      versionName: manifest?.version_name || manifest?.version || "",
      distribution: "unknown"
    },
    activeTab: createBoundedActiveTab(activeTab2),
    session: context.session || null,
    environment: {
      browser: context.browser || null,
      page: context.page || null,
      communication: context.communication || null
    },
    summary: {
      blockedPlacements: safeState.currentPageBlockedPlacements || 0,
      uniqueMixLists: safeState.currentPageBlocked || Object.keys(byListId).length,
      blockedPlacementsBySurface: bySurface,
      blockedPlacementsByListId: byListId,
      duplicatePlacements: Object.fromEntries(
        Object.entries(byListId).filter(([, value]) => value.count > 1)
      )
    },
    scanHealth: safeState.currentPageScanHealth || {},
    retention: safeState.currentPageRetention || {},
    userIssues: safeState.currentPageUserIssues || [],
    events,
    unblockedCandidates: safeState.currentPageUnblockedCandidates || [],
    lifetimeStats: safeState.stats || {},
    settings: safeState.settings || {},
    privacyNotice: "This voluntary local export can contain YouTube URLs, visible card text, bounded DOM structure, browser/build details, counters, and settings. Review it before sharing."
  };
}
function getEventTitle(event) {
  return event?.card?.title || event?.label || event?.listId || event?.triggerLink?.ariaLabel || "Mix";
}
function getEventVideoIds(event) {
  const values = [
    event?.videoId,
    event?.card?.primaryVideoId
  ].filter(Boolean);
  return [...new Set(values)].slice(0, 2);
}
function isEventMarked(userIssues, eventId) {
  return (userIssues || []).some((issue) => issue.type === "incorrectly-blocked" && issue.targetEventId === eventId);
}

// src/features/diagnostics/popup/clipboard.js
async function writePageLogToClipboard({
  state,
  activeTab: activeTab2,
  manifest
}) {
  const log = createPageLog({ state, activeTab: activeTab2, manifest });
  await navigator.clipboard.writeText(JSON.stringify(log, null, 2));
}

// src/features/diagnostics/popup/panel.js
var surfaceOrder = ["watchSidebar", "endScreen", "recommendations", "search"];
function getSurfaceLabel(surface, getMessage2) {
  const keys = {
    recommendations: "popupRecommendations",
    search: "popupSearchResults",
    watchSidebar: "popupWatchSidebar",
    endScreen: "popupEndScreen"
  };
  return getMessage2(keys[surface]) || surface;
}
function getPositionText(position, getMessage2) {
  if (!position?.slot) return "";
  return `${getMessage2("popupSlotLabel", "slot")} ${position.slot}/${position.totalSlots || "?"}`;
}
function getEventMeta(event, getMessage2) {
  const parts = [];
  const position = getPositionText(
    event.position || event.card?.position,
    getMessage2
  );
  const videoIds = getEventVideoIds(event);
  if (event.listId) parts.push(event.listId);
  if (videoIds.length) parts.push(videoIds.join(", "));
  parts.push(getSurfaceLabel(event.surface, getMessage2));
  if (position) parts.push(position);
  if (event.decision?.targetResolution) {
    parts.push(event.decision.targetResolution);
  }
  return parts.filter(Boolean).join(" \xB7 ");
}
function renderSurfaceBreakdown(bySurface, elements2, getMessage2, formatNumber2) {
  elements2.pageSurfaceBreakdown.replaceChildren();
  surfaceOrder.map((surface) => [surface, bySurface[surface] || 0]).filter(([, count]) => count > 0).forEach(([surface, count]) => {
    const chip = document.createElement("span");
    const label = document.createElement("span");
    const value = document.createElement("strong");
    chip.className = "surface-chip";
    label.textContent = getSurfaceLabel(surface, getMessage2);
    value.textContent = formatNumber2(count);
    chip.append(label, value);
    elements2.pageSurfaceBreakdown.append(chip);
  });
  elements2.pageSurfaceBreakdown.classList.toggle(
    "hidden",
    !elements2.pageSurfaceBreakdown.childElementCount
  );
}
function createIssueButton(event, marked, getMessage2, onIssue) {
  const button = document.createElement("button");
  button.className = "page-item-report secondary-button";
  button.type = "button";
  button.disabled = marked;
  button.textContent = marked ? getMessage2("popupIssueMarked") : getMessage2("popupMarkIncorrect");
  button.addEventListener("click", () => {
    onIssue({
      type: "incorrectly-blocked",
      targetEventId: event.eventId,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  return button;
}
function renderBlockedEvents(events, userIssues, elements2, getMessage2, onIssue) {
  elements2.currentPageItems.replaceChildren();
  events.forEach((event) => {
    const listItem = document.createElement("li");
    const title = document.createElement("span");
    const meta = document.createElement("span");
    title.className = "page-item-title";
    title.textContent = getEventTitle(event);
    listItem.append(title);
    const metaText = getEventMeta(event, getMessage2);
    if (metaText) {
      meta.className = "page-item-meta";
      meta.textContent = metaText;
      listItem.append(meta);
    }
    listItem.append(createIssueButton(
      event,
      isEventMarked(userIssues, event.eventId),
      getMessage2,
      onIssue
    ));
    elements2.currentPageItems.append(listItem);
  });
}
function renderManualCaptureStatus(userIssues, elements2, getMessage2, isCapturePending, captureMessageKey) {
  if (isCapturePending) {
    elements2.manualCaptureStatus.textContent = getMessage2(
      "popupCapturingEvidence"
    );
    elements2.manualCaptureStatus.classList.remove("hidden");
    elements2.reportMissedMix.disabled = true;
    elements2.reportMissedMix.textContent = getMessage2(
      "popupCapturingEvidence"
    );
    return;
  }
  if (captureMessageKey) {
    elements2.manualCaptureStatus.textContent = getMessage2(captureMessageKey);
    elements2.manualCaptureStatus.classList.remove("hidden");
    elements2.reportMissedMix.disabled = false;
    elements2.reportMissedMix.textContent = getMessage2("popupMarkMissed");
    return;
  }
  const issue = userIssues.find((item) => item.type === "missed-visible-mix");
  const capture = issue?.capture;
  let message = "";
  if (capture?.status === "captured") {
    message = Number(capture.summary?.likelyCandidates) > 0 ? getMessage2("popupEvidenceCaptured") : getMessage2("popupContextCaptured");
  } else if (capture?.status === "empty") {
    message = getMessage2("popupNoVisibleCards");
  } else if (capture?.status === "unavailable") {
    message = getMessage2("popupCaptureUnavailable");
  } else if (capture && capture.status !== "stale") {
    message = getMessage2("popupCaptureFailed");
  }
  elements2.manualCaptureStatus.textContent = message;
  elements2.manualCaptureStatus.classList.toggle("hidden", !message);
  elements2.reportMissedMix.disabled = capture?.status === "captured";
  elements2.reportMissedMix.textContent = capture?.status === "captured" ? getMessage2("popupIssueCaptured") : getMessage2("popupMarkMissed");
}
function renderDiagnosticsPanel(state, elements2, {
  getMessage: getMessage2,
  formatNumber: formatNumber2,
  isCapturePending = false,
  captureMessageKey = "",
  onIssue
}) {
  const events = Array.isArray(state.currentPageBlockedItems) ? state.currentPageBlockedItems : [];
  const userIssues = Array.isArray(state.currentPageUserIssues) ? state.currentPageUserIssues : [];
  const bySurface = state.currentPageBlockedBySurface || {};
  elements2.currentPageBlocked.textContent = formatNumber2(state.currentPageBlocked);
  elements2.pageBlockedPlacements.textContent = formatNumber2(
    state.currentPageBlockedPlacements
  );
  elements2.currentPageEmpty.classList.toggle("hidden", events.length > 0);
  elements2.currentPageItems.classList.toggle("hidden", events.length === 0);
  renderSurfaceBreakdown(bySurface, elements2, getMessage2, formatNumber2);
  renderBlockedEvents(events, userIssues, elements2, getMessage2, onIssue);
  renderManualCaptureStatus(
    userIssues,
    elements2,
    getMessage2,
    isCapturePending,
    captureMessageKey
  );
}

// src/features/stats/popup/panel.js
function renderStatsPanel(state, elements2, formatNumber2, applyTheme2) {
  const stats = state.stats || {};
  const settings = state.settings || {};
  const bySurface = stats.blockedBySurface || {};
  elements2.totalBlocked.textContent = formatNumber2(stats.totalBlocked);
  elements2.urlsCleaned.textContent = formatNumber2(stats.urlsCleaned);
  elements2.recommendationsBlocked.textContent = formatNumber2(
    bySurface.recommendations
  );
  elements2.searchBlocked.textContent = formatNumber2(bySurface.search);
  elements2.watchSidebarBlocked.textContent = formatNumber2(bySurface.watchSidebar);
  elements2.endScreenBlocked.textContent = formatNumber2(bySurface.endScreen);
  elements2.showBadge.checked = Boolean(settings.showBadge);
  elements2.showDetailedCounters.checked = Boolean(settings.showDetailedCounters);
  elements2.theme.value = settings.theme || "system";
  applyTheme2(settings.theme);
  elements2.details.classList.toggle("hidden", !settings.showDetailedCounters);
}

// src/app/popup/elements.js
function getPopupElements() {
  return {
    status: document.getElementById("status"),
    currentPagePanel: document.getElementById("currentPagePanel"),
    totalBlocked: document.getElementById("totalBlocked"),
    urlsCleaned: document.getElementById("urlsCleaned"),
    currentPageBlocked: document.getElementById("currentPageBlocked"),
    currentPageEmpty: document.getElementById("currentPageEmpty"),
    currentPageItems: document.getElementById("currentPageItems"),
    pageBlockedPlacements: document.getElementById("pageBlockedPlacements"),
    pageSurfaceBreakdown: document.getElementById("pageSurfaceBreakdown"),
    manualCaptureStatus: document.getElementById("manualCaptureStatus"),
    copyPageLog: document.getElementById("copyPageLog"),
    reportMissedMix: document.getElementById("reportMissedMix"),
    recommendationsBlocked: document.getElementById("recommendationsBlocked"),
    searchBlocked: document.getElementById("searchBlocked"),
    watchSidebarBlocked: document.getElementById("watchSidebarBlocked"),
    endScreenBlocked: document.getElementById("endScreenBlocked"),
    details: document.getElementById("details"),
    theme: document.getElementById("theme"),
    showBadge: document.getElementById("showBadge"),
    showDetailedCounters: document.getElementById("showDetailedCounters"),
    resetCounters: document.getElementById("resetCounters")
  };
}

// src/app/popup/diagnosticActions.js
function createRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
function createDiagnosticActions({
  elements: elements2,
  getContext,
  render: render2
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
    if (state?.ok) render2(state);
  }
  function showCaptureMessage(key) {
    captureMessageKey = key;
    elements2.manualCaptureStatus.textContent = getMessage(key);
    elements2.manualCaptureStatus.classList.remove("hidden");
    elements2.reportMissedMix.disabled = false;
    elements2.reportMissedMix.textContent = getMessage("popupMarkMissed");
  }
  async function performCapture() {
    const context = getContext();
    const expectedPageSessionId = context.latestState.diagnosticContext?.session?.id || "";
    const expectedPageUrl = context.latestState.diagnosticContext?.page?.url || "";
    captureMessageKey = "";
    capturedState = null;
    if (!context.activeTabId || !expectedPageSessionId || !expectedPageUrl) {
      showCaptureMessage("popupCaptureUnavailable");
      return;
    }
    elements2.reportMissedMix.disabled = true;
    elements2.copyPageLog.disabled = true;
    elements2.reportMissedMix.textContent = getMessage("popupCapturingEvidence");
    elements2.manualCaptureStatus.textContent = getMessage(
      "popupCapturingEvidence"
    );
    elements2.manualCaptureStatus.classList.remove("hidden");
    try {
      const state = await sendPopupMessage({
        type: "capture-missed-visible-mix",
        tabId: context.activeTabId,
        requestId: createRequestId(),
        expectedPageSessionId,
        expectedPageUrl,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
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
      elements2.copyPageLog.disabled = false;
    }
  }
  function captureMissedMix() {
    if (!capturePromise) {
      capturePromise = performCapture().finally(() => {
        capturePromise = null;
        if (capturedState) {
          const state = capturedState;
          capturedState = null;
          render2(state);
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
      render2(refreshed);
      context = getContext();
    }
    await writePageLogToClipboard({
      state: context.latestState,
      activeTab: context.activeTab,
      manifest: getManifest()
    });
    const originalLabel = getMessage("popupCopyPageLog", "Copy page log");
    elements2.copyPageLog.textContent = getMessage("popupCopied", "Copied");
    window.clearTimeout(copyResetTimer);
    copyResetTimer = window.setTimeout(() => {
      elements2.copyPageLog.textContent = originalLabel;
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

// src/app/popup/view.js
function formatNumber(value) {
  return new Intl.NumberFormat().format(value || 0);
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme || "system";
}

// src/app/popup/index.js
var elements = getPopupElements();
var activeTab = null;
var activeTabId = null;
var latestState = {};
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
    onIssue: (issue) => diagnosticActions.markIssue(issue).catch(() => {
    })
  });
}
var diagnosticActions = createDiagnosticActions({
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
