// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  getBlockingPreset,
  blockingSettingsChanged,
  createBlockingPolicy
} from "../../features/blocking-settings/core/model.js";
import {
  createPauseTimer,
  getActivePause
} from "../../features/blocking-settings/core/pause.js";
import { getMessage, getUiLanguage } from "../../platform/chrome/popup.js";
import { localizeDocument } from "../../platform/dom/localization.js";
import { sizeTouchControls } from "../../platform/dom/touchControls.js";
import { AUTOPLAY_OFF_KEY, isAutoplayOff } from "../../features/autoplay/preferences.js";
import {
  BROWSING_IMAGES_KEY,
  normalizeBrowsingImages
} from "../../features/browsing-images/preferences.js";
import { connectPreferenceControl, downloadPolicy, watchTheme } from "./preferences.js";

sizeTouchControls();
const ruleFields = document.getElementById("blockingRules");
const ruleInputs = ruleFields.querySelectorAll("[data-rule]");
const presetButtons = ruleFields.querySelectorAll("[data-preset]");
const management = document.getElementById("management");
const prepareLock = document.getElementById("prepareLock");
const prepareLockRow = document.getElementById("prepareLockRow");
const lockStatus = document.getElementById("lockStatus");
const pauseNotice = document.getElementById("pauseNotice");
const exportPolicy = document.getElementById("exportPolicy");
const error = document.getElementById("settingsError");
document.getElementById("lockHeading").closest("section").hidden = process.env.YMB_OPERA === true;

let latest;
let revision = 0;
let saving = false;
let needsRead = false;
const schedulePauseEnd = createPauseTimer(renderPauseNotice);

function renderPauseNotice() {
  const pausedUntil = getActivePause(latest?.pausedUntil);
  pauseNotice.hidden = !pausedUntil;
  schedulePauseEnd(pausedUntil);
}

function render(state) {
  if ((!latest && state.lockOnForceInstall) || (state.forceInstalled && !latest?.forceInstalled) ||
      (state.lockSource && !latest?.lockSource)) management.open = true;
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

  const statusKey = locked ? "blockingLockedHint" :
    state.forceInstalled ? "blockingForceInstalledHint" :
      state.lockOnForceInstall ? "blockingPreparedHint" : "blockingLockHint";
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

  const response = await chrome.runtime.sendMessage(preset
    ? { type: "set-blocking-preset", preset }
    : patch
    ? { type: "update-blocking-settings", patch }
    : { type: "get-blocking-settings" }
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
  preview: mode => { document.getElementById("imagePreview").dataset.mode = mode; }
});
watchTheme();
loadSettings();
