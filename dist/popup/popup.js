// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

// src/shared/youtubeSites.js
var DESKTOP_ORIGIN = "https://www.youtube.com";
var MOBILE_ORIGIN = "https://m.youtube.com";
var YOUTUBE_HOSTS = [DESKTOP_ORIGIN + "/*", MOBILE_ORIGIN + "/*"];
function isYouTubePage(url) {
  return !url.username && !url.password && !url.port && (url.protocol === "https:" && (url.origin === DESKTOP_ORIGIN || url.origin === MOBILE_ORIGIN) || url.protocol === "http:" && url.hostname === "www.youtube.com");
}
function parseYouTubePage(value) {
  try {
    const url = new URL(value);
    return isYouTubePage(url) ? url : null;
  } catch {
    return null;
  }
}
function isYouTubeLink(url) {
  return isYouTubePage(url) || !url.username && !url.password && !url.port && url.hostname === "youtube.com" && (url.protocol === "https:" || url.protocol === "http:");
}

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
function getMessage(key, fallback = "", substitutions) {
  return chrome.i18n.getMessage(key, substitutions) || fallback || key;
}
function getUiLanguage() {
  return getMessage("appLocale", chrome.i18n.getUILanguage?.() || "en");
}
function isSupportedYouTubeTab(tab) {
  return Boolean(parseYouTubePage(tab?.url));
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

// src/platform/dom/touchControls.js
function sizeTouchControls(view = window) {
  const touch = view.navigator.maxTouchPoints > 0 || view.matchMedia("(pointer: coarse)").matches;
  view.document.documentElement.toggleAttribute("data-touch", touch);
}

// src/features/blocking-settings/core/model.js
var BLOCKING_PREFERENCES_KEY = "blockingPreferences";
var STRICT_BLOCKING_RULES = Object.freeze({
  recommendations: true,
  search: true,
  watchSidebar: true,
  endScreen: true,
  cleanMixLinks: true,
  hidePlaylistCards: false
});
var PAUSED_BLOCKING_RULES = Object.freeze(
  Object.fromEntries(Object.keys(STRICT_BLOCKING_RULES).map((key) => [key, false]))
);
var LINKS_ONLY_BLOCKING_RULES = Object.freeze({
  ...PAUSED_BLOCKING_RULES,
  cleanMixLinks: true
});
function sameBlockingRules(first, second) {
  return Object.keys(STRICT_BLOCKING_RULES).every((key) => first[key] === second[key]);
}
function getBlockingPreset(rules) {
  if (sameBlockingRules(rules, STRICT_BLOCKING_RULES)) return "strict";
  if (sameBlockingRules(rules, LINKS_ONLY_BLOCKING_RULES)) return "links";
  return "custom";
}
function blockingSettingsChanged(changes, area) {
  return area === "local" && Object.hasOwn(changes, BLOCKING_PREFERENCES_KEY) || area === "managed" && (Object.hasOwn(changes, "blockingRules") || Object.hasOwn(changes, "lockBlockingSettings"));
}

// src/features/blocking-settings/core/pause.js
var BLOCKING_PAUSE_DURATION = 15 * 60 * 1e3;
var PAUSED_UNTIL_RESUMED = -1;
function getActivePause(value, now = Date.now()) {
  if (value === PAUSED_UNTIL_RESUMED) return value;
  return Number.isSafeInteger(value) && value > now && value <= now + BLOCKING_PAUSE_DURATION ? value : 0;
}
function createPauseTimer(onEnd) {
  let timer;
  return (deadline) => {
    clearTimeout(timer);
    const now = Date.now();
    const activeDeadline = getActivePause(deadline, now);
    if (activeDeadline > 0) timer = setTimeout(onEnd, activeDeadline - now);
  };
}

// src/features/blocking-settings/popup/shortcut.js
var modeKeys = {
  strict: "blockingModeStrict",
  links: "blockingModeLinksOnly",
  custom: "blockingModeCustom"
};
function connectBlockingSettingsShortcut({
  button,
  mode,
  presets,
  pauseButton,
  pauseControls,
  pauseOptions,
  timedButton,
  pauseError,
  onPauseChanged
}) {
  let latest;
  let pending = false;
  let revision = 0;
  let reloadAfterChange = false;
  const schedulePauseEnd = createPauseTimer(render2);
  const presetButtons = presets.querySelectorAll("[data-preset]");
  const menuToggle = pauseOptions.querySelector("summary");
  function render2() {
    const pausedUntil2 = getActivePause(latest?.pausedUntil);
    const locked = Boolean(latest?.lockSource);
    const current = latest && getBlockingPreset(latest.rules);
    schedulePauseEnd(pausedUntil2);
    pauseControls.classList.toggle("hidden", locked);
    pauseOptions.classList.toggle("hidden", Boolean(pausedUntil2) || !latest);
    if (pausedUntil2 || locked) pauseOptions.open = false;
    pauseButton.toggleAttribute("data-paused", Boolean(pausedUntil2));
    pauseButton.disabled = pending || !latest || locked;
    timedButton.disabled = pauseButton.disabled;
    pauseButton.textContent = getMessage(pausedUntil2 ? "blockingResume" : "blockingPauseManual");
    pauseButton.setAttribute("aria-label", getMessage(pausedUntil2 ? "blockingResume" : "blockingPauseManualLabel"));
    if (latest) mode.textContent = getMessage(locked ? "blockingModeLocked" : modeKeys[current]);
    presets.hidden = locked || !latest || Boolean(pausedUntil2);
    for (const option of presetButtons) {
      const preset2 = option.dataset.preset;
      option.hidden = preset2 === "custom" && current !== preset2 && !latest?.hasCustomPreset;
      option.setAttribute("aria-pressed", String(current === preset2));
      option.setAttribute("aria-disabled", String(locked || pending || !latest));
    }
    onPauseChanged(pausedUntil2, current);
  }
  function showError(key) {
    pauseError.textContent = getMessage(key);
    pauseError.hidden = false;
  }
  async function refreshSettings() {
    if (pending) {
      reloadAfterChange = true;
      return;
    }
    const request = ++revision;
    const response = await sendPopupMessage({ type: "get-blocking-settings" }).catch(() => null);
    if (request !== revision) return;
    if (!response?.ok || !response.blockingSettings) {
      if (!latest) showError("blockingLoadError");
      return;
    }
    latest = response.blockingSettings;
    render2();
  }
  async function change(message) {
    if (pending || !latest || latest.lockSource) return;
    revision++;
    pending = true;
    pauseError.hidden = true;
    pauseOptions.open = false;
    render2();
    let response;
    try {
      response = await sendPopupMessage(message);
      if (response?.blockingSettings) latest = response.blockingSettings;
    } catch {
      reloadAfterChange = true;
    } finally {
      pending = false;
      if (!response?.ok && !latest.lockSource) showError("blockingSaveError");
      render2();
      if (reloadAfterChange) {
        reloadAfterChange = false;
        refreshSettings();
      }
    }
  }
  button.addEventListener("click", () => chrome.runtime.openOptionsPage().catch(() => showError("blockingLoadError")));
  pauseButton.addEventListener("click", async () => {
    const paused = !getActivePause(latest?.pausedUntil);
    await change({ type: "set-blocking-paused", paused, untilResumed: paused });
    if (document.activeElement === document.body) pauseButton.focus({ preventScroll: true });
  });
  timedButton.addEventListener("click", async () => {
    await change({ type: "set-blocking-paused", paused: true, untilResumed: false });
    if (document.activeElement === document.body) pauseButton.focus({ preventScroll: true });
  });
  for (const option of presetButtons) {
    option.addEventListener("click", () => {
      if (option.getAttribute("aria-pressed") !== "true") {
        change({ type: "set-blocking-preset", preset: option.dataset.preset });
      }
    });
  }
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !pauseOptions.open) return;
    event.preventDefault();
    pauseOptions.open = false;
    menuToggle.focus();
  });
  for (const type of ["pointerdown", "focusin"]) {
    document.addEventListener(type, (event) => {
      if (pauseOptions.open && !pauseOptions.contains(event.target)) pauseOptions.open = false;
    });
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (blockingSettingsChanged(changes, area)) refreshSettings();
  });
  refreshSettings();
}

// src/features/diagnostics/popup/model.js
function boundedText(value, limit) {
  return String(value || "").slice(0, limit);
}
function createBoundedActiveTab(activeTab) {
  if (!activeTab) return null;
  return {
    title: boundedText(activeTab.title, 240),
    url: boundedText(activeTab.url, 1e3)
  };
}
function createPageLog({
  state,
  activeTab,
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
    activeTab: createBoundedActiveTab(activeTab),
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
function hasCleanedWatchLink(state) {
  const page = state.diagnosticContext?.page;
  const events = state.currentPageUrlCleanEvents;
  if (page?.pathname !== "/watch" || !page.url || !Array.isArray(events)) {
    return false;
  }
  return events.some((event) => {
    try {
      return new URL(event.cleanedUrl, page.url).href === page.url;
    } catch (_error) {
      return false;
    }
  });
}
function getStandaloneVideoUrl(event) {
  const ids = new Set([
    event?.videoId,
    event?.triggerLink?.videoId,
    event?.card?.primaryVideoId,
    event?.card?.primaryLink?.videoId
  ].filter(Boolean));
  const [id] = ids;
  if (ids.size !== 1 || typeof id !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(id)) return "";
  const raw = event.url || event.triggerLink?.url || event.card?.primaryLink?.url;
  const page = parseYouTubePage(event.pageUrl) || parseYouTubePage(raw);
  const origin = page?.origin === MOBILE_ORIGIN ? MOBILE_ORIGIN : DESKTOP_ORIGIN;
  const destination = `${origin}/watch?v=${id}`;
  if (!raw) return destination;
  try {
    const url = new URL(raw, origin);
    if (!isYouTubeLink(url) || url.pathname !== "/watch") return destination;
    const videos = url.searchParams.getAll("v");
    if (videos.some((value) => value !== id)) return "";
    const times = url.searchParams.getAll("t");
    if (videos.length === 1 && times.length === 1 && /^(?:\d{1,7}|(?=\d)(?:\d{1,3}h)?(?:\d{1,4}m)?(?:\d{1,7}s)?)$/.test(times[0])) {
      return destination + "&t=" + times[0];
    }
  } catch {
  }
  return destination;
}
function getQuickVideo(events) {
  let choice = null;
  for (const event of events) {
    const url = getStandaloneVideoUrl(event);
    if (!url) continue;
    if (choice && choice.url !== url) return null;
    const title = getEventTitle(event);
    if (!choice || choice.generic) {
      choice = { url, title, generic: title === event.listId || title === "Mix" };
    }
  }
  return choice && !choice.generic ? { url: choice.url, title: choice.title } : null;
}
function isEventMarked(userIssues, eventId) {
  return (userIssues || []).some((issue) => issue.type === "incorrectly-blocked" && issue.targetEventId === eventId);
}

// src/features/diagnostics/popup/clipboard.js
async function writePageLogToClipboard({
  state,
  activeTab,
  manifest
}) {
  const log = createPageLog({ state, activeTab, manifest });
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
  const position = getPositionText(
    event.position || event.card?.position,
    getMessage2
  );
  return [getSurfaceLabel(event.surface, getMessage2), position].filter(Boolean).join(" \xB7 ");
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
function createIssueButton(event, getMessage2, onIssue) {
  const button = document.createElement("button");
  button.className = "page-item-report";
  button.type = "button";
  button.addEventListener("click", async () => {
    if (button.getAttribute("aria-disabled") === "true") return;
    button.setAttribute("aria-disabled", "true");
    try {
      await onIssue({
        type: "incorrectly-blocked",
        targetEventId: event.eventId,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    } finally {
      if (!button.hasAttribute("data-marked")) button.setAttribute("aria-disabled", "false");
    }
  });
  return button;
}
var mountedRows = /* @__PURE__ */ new WeakMap();
function renderQuickVideo(events, elements2) {
  const { quickVideo, quickVideoTitle } = elements2;
  if (!quickVideo) return;
  const choice = getQuickVideo(events);
  quickVideo.hidden = !choice;
  if (!choice) {
    quickVideo.removeAttribute("href");
    quickVideoTitle.textContent = "";
    return;
  }
  quickVideo.href = choice.url;
  quickVideoTitle.textContent = choice.title;
}
function renderBlockedEvents(events, userIssues, elements2, getMessage2, onIssue) {
  const list = elements2.currentPageItems;
  const prior = mountedRows.get(list) || /* @__PURE__ */ new Map();
  const rows = /* @__PURE__ */ new Map();
  renderQuickVideo(events, elements2);
  events.forEach((event, index2) => {
    const titleText = getEventTitle(event);
    const metaText = getEventMeta(event, getMessage2);
    const videoUrl = getStandaloneVideoUrl(event);
    const key = JSON.stringify([event.eventId || index2, titleText, metaText, videoUrl]);
    let row = prior.get(key);
    if (!row) {
      const item = document.createElement("li");
      const title = document.createElement("bdi");
      title.className = "page-item-title";
      title.textContent = titleText;
      item.append(title);
      if (metaText) {
        const meta = document.createElement("span");
        meta.className = "page-item-meta";
        meta.textContent = metaText;
        item.append(meta);
      }
      const actions = document.createElement("div");
      actions.className = "page-item-actions";
      if (videoUrl) {
        const link = document.createElement("a");
        link.className = "page-item-open";
        link.href = videoUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = getMessage2("popupOpenVideo");
        link.setAttribute("aria-label", link.textContent + " \xB7 " + titleText);
        actions.append(link);
      }
      const button = createIssueButton(event, getMessage2, onIssue);
      actions.append(button);
      item.append(actions);
      row = { item, button };
    }
    const marked = isEventMarked(userIssues, event.eventId);
    const label = getMessage2(marked ? "popupIssueMarked" : "popupMarkIncorrect");
    if (row.button.textContent !== label) {
      row.button.textContent = label;
      row.button.setAttribute("aria-label", label + " \xB7 " + titleText);
      row.button.toggleAttribute("data-marked", marked);
      row.button.setAttribute("aria-disabled", String(marked));
    }
    rows.set(key, row);
  });
  for (const [key, row] of prior) if (!rows.has(key)) row.item.remove();
  let index = 0;
  for (const { item } of rows.values()) {
    const at = list.children[index++];
    if (at !== item) list.insertBefore(item, at || null);
  }
  mountedRows.set(list, rows);
}
function renderManualCaptureStatus(userIssues, elements2, getMessage2, isCapturePending, captureMessageKey) {
  const issue = userIssues.find((item) => item.type === "missed-visible-mix");
  const capture = issue?.capture;
  const captureReady = capture?.status === "captured";
  elements2.pageLog.toggleAttribute("data-capture-ready", captureReady);
  elements2.reportMissedMix.classList.toggle("hidden", captureReady);
  if (isCapturePending) {
    elements2.manualCaptureStatus.textContent = getMessage2(
      "popupCapturingEvidence"
    );
    elements2.manualCaptureStatus.classList.remove("hidden");
    elements2.reportMissedMix.disabled = true;
    return;
  }
  if (captureMessageKey) {
    elements2.manualCaptureStatus.textContent = getMessage2(captureMessageKey);
    elements2.manualCaptureStatus.classList.remove("hidden");
    elements2.reportMissedMix.disabled = false;
    return;
  }
  let message = "";
  if (captureReady) {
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
  elements2.reportMissedMix.disabled = captureReady;
}
function renderDiagnosticsPanel(state, elements2, {
  getMessage: getMessage2,
  formatNumber: formatNumber2,
  isCapturePending = false,
  captureMessageKey = "",
  onIssue
}) {
  const events = Array.isArray(state.currentPageBlockedItems) ? state.currentPageBlockedItems.map((event) => ({
    ...event,
    pageUrl: state.diagnosticContext?.page?.url || event.pageUrl
  })) : [];
  const userIssues = Array.isArray(state.currentPageUserIssues) ? state.currentPageUserIssues : [];
  const bySurface = state.currentPageBlockedBySurface || {};
  elements2.currentPageBlocked.textContent = formatNumber2(state.currentPageBlocked);
  elements2.pageBlockedPlacements.textContent = formatNumber2(
    state.currentPageBlockedPlacements
  );
  elements2.pageUniqueLists.classList.toggle(
    "hidden",
    !(state.currentPageBlockedPlacements > state.currentPageBlocked)
  );
  elements2.cleanedWatchLink.classList.toggle("hidden", !hasCleanedWatchLink(state));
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
    pageBlockedLabel: document.getElementById("pageBlockedLabel"),
    quickVideo: document.getElementById("quickVideo"),
    quickVideoTitle: document.getElementById("quickVideoTitle"),
    pageUniqueLists: document.getElementById("pageUniqueLists"),
    cleanedWatchLink: document.getElementById("cleanedWatchLink"),
    pageSurfaceBreakdown: document.getElementById("pageSurfaceBreakdown"),
    manualCaptureStatus: document.getElementById("manualCaptureStatus"),
    pageLog: document.getElementById("pageLog"),
    copyPageLog: document.getElementById("copyPageLog"),
    feedbackGmail: document.getElementById("feedbackGmail"),
    feedbackOutlook: document.getElementById("feedbackOutlook"),
    feedbackAddress: document.getElementById("feedbackAddress"),
    reportMissedMix: document.getElementById("reportMissedMix"),
    recommendationsBlocked: document.getElementById("recommendationsBlocked"),
    searchBlocked: document.getElementById("searchBlocked"),
    watchSidebarBlocked: document.getElementById("watchSidebarBlocked"),
    endScreenBlocked: document.getElementById("endScreenBlocked"),
    details: document.getElementById("details"),
    theme: document.getElementById("theme"),
    showBadge: document.getElementById("showBadge"),
    showDetailedCounters: document.getElementById("showDetailedCounters"),
    resetCounters: document.getElementById("resetCounters"),
    settingsSaveError: document.getElementById("settingsSaveError")
  };
}

// src/app/popup/preferences.js
function connectPopupPreferences({ elements: elements2, applyTheme: applyTheme2, getMessage: getMessage2, getTabId, send, render: render2, restore }) {
  const { theme, showBadge, showDetailedCounters, resetCounters, settingsSaveError } = elements2;
  const controls = [theme, showBadge, showDetailedCounters, resetCounters];
  let pending = false;
  async function save(message) {
    if (pending) return;
    pending = true;
    const focused = document.activeElement;
    for (const control of controls) control.disabled = true;
    settingsSaveError.hidden = true;
    try {
      const state = await send({ ...message, tabId: getTabId(), view: "popup" });
      if (!state?.ok) throw new Error("Save failed");
      render2(state);
    } catch {
      restore();
      settingsSaveError.hidden = false;
    } finally {
      pending = false;
      for (const control of controls) control.disabled = false;
      if (document.activeElement === document.body && controls.includes(focused)) {
        focused.focus({ preventScroll: true });
      }
    }
  }
  for (const [key, control] of Object.entries({ theme, showBadge, showDetailedCounters })) {
    control.addEventListener("change", () => {
      const value = control === theme ? control.value : control.checked;
      if (control === theme) applyTheme2(value);
      save({ type: "update-settings", settings: { [key]: value } });
    });
  }
  resetCounters.addEventListener("click", () => {
    if (window.confirm(getMessage2("popupResetConfirm", "Reset all YouTube Mix Blocker counters?"))) {
      save({ type: "reset-stats" });
    }
  });
}

// src/platform/chrome/mobileAccess.js
var MOBILE_ACCESS = {
  origins: [MOBILE_ORIGIN + "/*"],
  permissions: ["scripting"]
};

// src/platform/chrome/siteAccess.js
function requestedSite(tab) {
  const page = parseYouTubePage(tab?.url);
  if (!Number.isInteger(tab?.id) || page?.protocol !== "https:") return null;
  if (page.origin === MOBILE_ORIGIN) return MOBILE_ACCESS;
  return { origins: [page.origin + "/*"] };
}
async function checkSiteAccess(tab, mobileSetting = false) {
  const site = mobileSetting ? MOBILE_ACCESS : requestedSite(tab);
  if (!site || !chrome.permissions?.contains) return null;
  try {
    return await chrome.permissions.contains(site);
  } catch {
    return null;
  }
}
async function pageSessionMatches(tab, sessionId) {
  if (!requestedSite(tab) || !sessionId) return false;
  try {
    const reply = await chrome.tabs.sendMessage(
      tab.id,
      { type: "get-page-session" },
      { frameId: 0 }
    );
    return reply?.sessionId === sessionId;
  } catch {
    return false;
  }
}
function requestSiteAccess(tab, mobileSetting = false) {
  const site = mobileSetting ? MOBILE_ACCESS : requestedSite(tab);
  return site && chrome.permissions?.request ? chrome.permissions.request(site) : false;
}
async function readGrantedMobileTab(tab) {
  const current = await chrome.tabs.get(tab.id);
  return parseYouTubePage(current?.url)?.origin === MOBILE_ORIGIN ? current : null;
}
async function reloadYouTubeTab(tab) {
  if (!requestedSite(tab)) return false;
  const current = await chrome.tabs.get(tab.id);
  if (!current || current.url !== tab.url || current.status === "loading") return false;
  await chrome.tabs.reload(tab.id);
  return true;
}

// src/app/popup/siteAction.js
function connectSiteAction({ button, label, siteName, settings, getMessage: getMessage2, changed, close }) {
  let tab = null;
  let mobileSetting = false;
  let access = null;
  let action = "";
  let probe = null;
  function render2(sessionId) {
    if (access === true && sessionId && probe?.id !== sessionId) {
      const current = { id: sessionId, matches: null };
      probe = current;
      pageSessionMatches(tab, sessionId).then((matches) => {
        if (probe !== current) return;
        current.matches = matches;
        changed();
      });
    } else if (!sessionId || access === false) {
      probe = null;
    }
    const ready = Boolean(sessionId) && access !== false && (access === null || probe?.matches === true);
    const checking = probe?.matches === null;
    action = access === false ? "allow" : access && !ready && !checking && tab?.status === "complete" ? "reload" : "";
    button.hidden = !action;
    if (action) {
      siteName.textContent = mobileSetting ? "m.youtube.com" : parseYouTubePage(tab.url).hostname;
      label.textContent = getMessage2(action === "allow" ? "popupAllowSite" : "popupReloadTab");
    }
    return ready;
  }
  button.addEventListener("click", async () => {
    if (button.disabled || !action) return;
    button.disabled = true;
    try {
      if (action === "allow") {
        if (await requestSiteAccess(tab, mobileSetting)) {
          if (mobileSetting) {
            tab = await readGrantedMobileTab(tab);
            mobileSetting = false;
          }
          access = true;
          changed();
        }
      } else {
        await reloadYouTubeTab(tab);
        close();
      }
    } catch {
      access = await checkSiteAccess(tab, mobileSetting);
      changed();
    } finally {
      button.disabled = false;
    }
  });
  return {
    // Permission can reveal the URL while this popup is still open. Keep the
    // status and diagnostic actions on the same verified tab as the button.
    get tab() {
      return tab;
    },
    render: render2,
    async initialize(activeTab) {
      tab = activeTab;
      mobileSetting = Boolean(settings && Number.isInteger(tab?.id) && !tab.url);
      access = await checkSiteAccess(tab, mobileSetting);
      if (mobileSetting) {
        if (access === false) settings.prepend(button);
        else access = null;
      }
    }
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
  const pendingIssues = /* @__PURE__ */ new Set();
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
      if (state?.stale || sessionId !== getContext().latestState.diagnosticContext?.session?.id || state?.ok && sessionId !== state.diagnosticContext?.session?.id) {
        return showCaptureMessage("popupPageChangedRetry");
      }
      if (!state?.ok) return showCaptureMessage("blockingSaveError");
      captureMessageKey = "";
      render2(state);
    } finally {
      pendingIssues.delete(request);
    }
  }
  function showCaptureMessage(key) {
    captureMessageKey = key;
    elements2.manualCaptureStatus.textContent = getMessage(key);
    elements2.manualCaptureStatus.classList.remove("hidden");
    elements2.reportMissedMix.disabled = false;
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
      if (state?.ok && (state.diagnosticContext?.session?.id !== expectedPageSessionId || getContext().latestState.diagnosticContext?.session?.id !== expectedPageSessionId)) {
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
    if (started.activeTabId !== context.activeTabId || sessionId !== context.latestState.diagnosticContext?.session?.id || sessionId !== refreshed.diagnosticContext?.session?.id) {
      return showCaptureMessage("popupPageChangedRetry");
    }
    render2(refreshed);
    await writePageLogToClipboard({
      state: refreshed,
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
  return new Intl.NumberFormat(document.documentElement.lang || void 0).format(value || 0);
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme || "system";
}
function renderPopupStatus(elements2, { active, pausedUntil: pausedUntil2, statsUnavailable: statsUnavailable2, preset: preset2 }, getMessage2) {
  const paused = Boolean(pausedUntil2);
  elements2.status.toggleAttribute("data-active", active && !paused && !statsUnavailable2);
  elements2.status.toggleAttribute("data-paused", paused);
  elements2.currentPagePanel.toggleAttribute("data-blocking-paused", paused);
  const linksOnly = preset2 === "links";
  elements2.currentPagePanel.toggleAttribute("data-links-only", linksOnly);
  const countLabel = getMessage2(paused || linksOnly ? "popupPreviouslyHidden" : "popupBlockedPlacements");
  if (elements2.pageBlockedLabel.textContent !== countLabel) {
    elements2.pageBlockedLabel.textContent = countLabel;
  }
  let status;
  if (pausedUntil2 === PAUSED_UNTIL_RESUMED) {
    status = getMessage2("blockingPausedUntilResumed");
  } else if (paused) {
    const time = new Intl.DateTimeFormat(document.documentElement.lang || void 0, {
      hour: "numeric",
      minute: "2-digit"
    }).format(pausedUntil2);
    status = getMessage2("blockingPausedUntil", "", [time]);
  } else {
    const key = statsUnavailable2 ? "popupStatsUnavailable" : linksOnly ? "blockingCleanLinks" : active ? "popupStatus" : "appDescription";
    status = getMessage2(key);
  }
  if (elements2.status.textContent !== status) elements2.status.textContent = status;
}

// src/app/popup/index.js
sizeTouchControls();
var elements = getPopupElements();
var activeTabId = null;
var latestState = {};
var pausedUntil = 0;
var preset = "";
var statsUnavailable = false;
var siteAction = connectSiteAction({
  button: document.getElementById("siteAction"),
  label: document.getElementById("siteActionLabel"),
  siteName: document.getElementById("siteName"),
  settings: document.querySelector(".settings-drawer .settings"),
  getMessage,
  changed: renderStatus,
  close: () => window.close()
});
function renderStatus() {
  const active = siteAction.render(latestState.diagnosticContext?.session?.id) && isSupportedYouTubeTab(siteAction.tab);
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
    onIssue: (issue) => diagnosticActions.markIssue(issue).catch(() => {
    })
  });
}
var diagnosticActions = createDiagnosticActions({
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
  elements,
  applyTheme,
  getMessage,
  render,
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
var feedbackAddress = elements.feedbackAddress.textContent;
var feedbackSubject = encodeURIComponent(
  getMessage("popupFeedbackEmailSubject", "YouTube Mix Blocker feedback", ["YouTube Mix Blocker"])
);
var feedbackPrompt = encodeURIComponent(getMessage("popupFeedbackEmailBody"));
var feedbackDraft = encodeURIComponent(
  `mailto:${feedbackAddress}?subject=${feedbackSubject}&body=${feedbackPrompt}`
);
elements.feedbackGmail.href = `https://mail.google.com/mail/?extsrc=mailto&url=${feedbackDraft}`;
elements.feedbackOutlook.href = `https://outlook.office.com/mail/deeplink/compose?mailtouri=${feedbackDraft}`;
refresh().catch(showStatsUnavailable);
