// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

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
function readBlockingRulePatch(value) {
  const patch = {};
  for (const key of Object.keys(STRICT_BLOCKING_RULES)) {
    if (typeof value?.[key] === "boolean") patch[key] = value[key];
  }
  return patch;
}
function normalizeBlockingRules(value) {
  return { ...STRICT_BLOCKING_RULES, ...readBlockingRulePatch(value) };
}
function sameBlockingRules(first, second) {
  return Object.keys(STRICT_BLOCKING_RULES).every((key) => first[key] === second[key]);
}
function getBlockingPreset(rules) {
  if (sameBlockingRules(rules, STRICT_BLOCKING_RULES)) return "strict";
  if (sameBlockingRules(rules, LINKS_ONLY_BLOCKING_RULES)) return "links";
  return "custom";
}
function createBlockingPolicy(rules) {
  return { lockBlockingSettings: true, blockingRules: normalizeBlockingRules(rules) };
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

// src/shared/youtubeSites.js
var DESKTOP_ORIGIN = "https://www.youtube.com";
var MOBILE_ORIGIN = "https://m.youtube.com";
var YOUTUBE_HOSTS = [DESKTOP_ORIGIN + "/*", MOBILE_ORIGIN + "/*"];

// src/platform/chrome/popup.js
function getMessage(key, fallback = "", substitutions) {
  return chrome.i18n.getMessage(key, substitutions) || fallback || key;
}
function getUiLanguage() {
  return getMessage("appLocale", chrome.i18n.getUILanguage?.() || "en");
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

// src/features/autoplay/preferences.js
var AUTOPLAY_OFF_KEY = "keepAutoplayOff";
var isAutoplayOff = (value) => value === true;

// src/features/browsing-images/preferences.js
var BROWSING_IMAGES_KEY = "browsingImagesMode";
function normalizeBrowsingImages(value) {
  return value === "blur" || value === "hide" ? value : "normal";
}

// src/platform/chrome/localPreference.js
function watchLocalPreference(key, onChange, onError) {
  let receivedChange = false;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !Object.hasOwn(changes, key)) return;
    receivedChange = true;
    onChange(changes[key].newValue);
  });
  chrome.storage.local.get(key).then((values) => {
    if (!receivedChange) onChange(values[key]);
  }, () => {
    if (!receivedChange) onError?.();
  });
}

// src/app/options/preferences.js
function watchTheme() {
  watchLocalPreference("settings", (value) => {
    const theme = value?.theme;
    document.documentElement.dataset.theme = ["light", "dark"].includes(theme) ? theme : "system";
  });
}
function downloadPolicy(policy, filename) {
  const json = JSON.stringify(policy, null, 2) + "\n";
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const download = document.createElement("a");
  download.href = url;
  download.download = filename;
  download.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1e3);
}
function connectPreferenceControl({ control, error: error2, key, normalize, preview = () => {
} }) {
  const property = control.type === "checkbox" ? "checked" : "value";
  let saved = normalize(void 0);
  let saving2 = false;
  function showError(message) {
    error2.textContent = getMessage(message);
    error2.hidden = false;
  }
  watchLocalPreference(key, (value) => {
    saved = normalize(value);
    control[property] = saved;
    preview(saved);
    control.disabled = saving2;
    error2.hidden = true;
  }, () => showError("blockingLoadError"));
  control.addEventListener("change", async () => {
    const focused = document.activeElement === control;
    const next = normalize(control[property]);
    preview(next);
    saving2 = true;
    control.disabled = true;
    error2.hidden = true;
    try {
      await chrome.storage.local.set({ [key]: next });
    } catch (_error) {
      control[property] = saved;
      preview(saved);
      showError("blockingSaveError");
    } finally {
      saving2 = false;
      control.disabled = false;
      if (focused && document.activeElement === document.body) control.focus({ preventScroll: true });
    }
  });
}

// src/app/options/index.js
sizeTouchControls();
var ruleFields = document.getElementById("blockingRules");
var ruleInputs = ruleFields.querySelectorAll("[data-rule]");
var presetButtons = ruleFields.querySelectorAll("[data-preset]");
var management = document.getElementById("management");
var prepareLock = document.getElementById("prepareLock");
var prepareLockRow = document.getElementById("prepareLockRow");
var lockStatus = document.getElementById("lockStatus");
var pauseNotice = document.getElementById("pauseNotice");
var exportPolicy = document.getElementById("exportPolicy");
var error = document.getElementById("settingsError");
document.getElementById("lockHeading").closest("section").hidden = false;
var latest;
var revision = 0;
var saving = false;
var needsRead = false;
var schedulePauseEnd = createPauseTimer(renderPauseNotice);
function renderPauseNotice() {
  const pausedUntil = getActivePause(latest?.pausedUntil);
  pauseNotice.hidden = !pausedUntil;
  schedulePauseEnd(pausedUntil);
}
function render(state) {
  if (!latest && state.lockOnForceInstall || state.forceInstalled && !latest?.forceInstalled || state.lockSource && !latest?.lockSource) management.open = true;
  latest = state;
  const locked = Boolean(state.lockSource);
  ruleFields.disabled = locked;
  renderPauseNotice();
  for (const input of ruleInputs) input.checked = state.rules[input.dataset.rule];
  const active = getBlockingPreset(state.rules);
  for (const button of presetButtons) {
    const preset = button.dataset.preset;
    button.hidden = preset === "custom" && active !== preset && !state.hasCustomPreset;
    button.setAttribute("aria-pressed", String(active === preset));
  }
  prepareLock.checked = state.lockOnForceInstall;
  prepareLock.disabled = state.forceInstalled;
  prepareLockRow.hidden = state.forceInstalled;
  exportPolicy.disabled = false;
  const statusKey = locked ? "blockingLockedHint" : state.forceInstalled ? "blockingForceInstalledHint" : state.lockOnForceInstall ? "blockingPreparedHint" : "blockingLockHint";
  lockStatus.textContent = getMessage(statusKey);
}
async function loadSettings(patch, preset) {
  if (saving) {
    needsRead = true;
    return;
  }
  const request = ++revision;
  const write = Boolean(patch || preset);
  const focused = document.activeElement;
  if (write) {
    error.hidden = true;
    saving = true;
    ruleFields.disabled = true;
    prepareLock.disabled = true;
    exportPolicy.disabled = true;
  }
  const response = await chrome.runtime.sendMessage(
    preset ? { type: "set-blocking-preset", preset } : patch ? { type: "update-blocking-settings", patch } : { type: "get-blocking-settings" }
  ).catch(() => null);
  if (request !== revision) return;
  saving = false;
  if (response?.blockingSettings || latest) render(response?.blockingSettings || latest);
  if (!response?.ok || !response.blockingSettings) {
    error.textContent = getMessage(write ? "blockingSaveError" : "blockingLoadError");
    error.hidden = Boolean(response?.blockingSettings?.lockSource);
  } else if (write || !error.textContent || error.textContent === getMessage("blockingLoadError")) {
    error.hidden = true;
  }
  if (write && document.activeElement === document.body && focused !== document.body) {
    focused?.focus({ preventScroll: true });
  }
  if (needsRead) {
    needsRead = false;
    loadSettings();
  }
}
ruleFields.addEventListener("change", ({ target }) => {
  if (target.dataset.rule) {
    loadSettings({ rules: { [target.dataset.rule]: target.checked } });
  }
});
for (const button of presetButtons) {
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-pressed") !== "true") loadSettings(null, button.dataset.preset);
  });
}
prepareLock.addEventListener("change", () => loadSettings({
  lockOnForceInstall: prepareLock.checked
}));
exportPolicy.addEventListener("click", () => {
  if (latest) downloadPolicy(createBlockingPolicy(latest.rules), "youtube-mix-blocker-policy.json");
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (blockingSettingsChanged(changes, area)) loadSettings();
});
localizeDocument({ getMessage, uiLanguage: getUiLanguage() });
connectPreferenceControl({
  control: document.getElementById("keepAutoplayOff"),
  error: document.getElementById("playbackError"),
  key: AUTOPLAY_OFF_KEY,
  normalize: isAutoplayOff
});
connectPreferenceControl({
  control: document.getElementById("browsingImagesMode"),
  error: document.getElementById("browsingImagesError"),
  key: BROWSING_IMAGES_KEY,
  normalize: normalizeBrowsingImages,
  preview: (mode) => {
    document.getElementById("imagePreview").dataset.mode = mode;
  }
});
watchTheme();
loadSettings();
