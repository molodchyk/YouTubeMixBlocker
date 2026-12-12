// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  LINKS_ONLY_BLOCKING_RULES,
  STRICT_BLOCKING_RULES,
  blockingSettingsChanged,
  createBlockingPolicy,
  sameBlockingRules
} from "../../features/blocking-settings/core/model.js";
import {
  createPauseTimer,
  getActivePause
} from "../../features/blocking-settings/core/pause.js";
import { getMessage, getUiLanguage } from "../../platform/chrome/popup.js";
import { localizeDocument } from "../../platform/dom/localization.js";
import { AUTOPLAY_OFF_KEY, isAutoplayOff } from "../../features/autoplay/preferences.js";
import {
  BROWSING_IMAGES_KEY,
  normalizeBrowsingImages
} from "../../features/browsing-images/preferences.js";
import { connectPreferenceControl } from "./preferences.js";

const ruleFields = document.getElementById("blockingRules");
const ruleInputs = ruleFields.querySelectorAll("[data-rule]");
const presetButtons = new Map([
  [document.getElementById("restoreStrict"), STRICT_BLOCKING_RULES],
  [document.getElementById("cleanLinksOnly"), LINKS_ONLY_BLOCKING_RULES]
]);
const prepareLock = document.getElementById("prepareLock");
const prepareLockRow = document.getElementById("prepareLockRow");
const lockStatus = document.getElementById("lockStatus");
const pauseNotice = document.getElementById("pauseNotice");
const exportPolicy = document.getElementById("exportPolicy");
const error = document.getElementById("settingsError");
document.getElementById("lockHeading").closest("section").hidden = process.env.YMB_OPERA === true;

let latest;
let revision = 0;
const schedulePauseEnd = createPauseTimer(renderPauseNotice);

function renderPauseNotice() {
  const pausedUntil = getActivePause(latest?.pausedUntil);
  pauseNotice.hidden = !pausedUntil;
  schedulePauseEnd(pausedUntil);
}

function render(state) {
  latest = state;
  const locked = Boolean(state.lockSource);
  ruleFields.disabled = locked;
  renderPauseNotice();
  for (const input of ruleInputs) input.checked = state.rules[input.dataset.rule];
  for (const [button, rules] of presetButtons) {
    button.setAttribute("aria-pressed", String(sameBlockingRules(state.rules, rules)));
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

async function loadSettings(patch) {
  const request = ++revision;
  error.hidden = true;
  if (patch) {
    ruleFields.disabled = true;
    prepareLock.disabled = true;
    exportPolicy.disabled = true;
  }

  const response = await chrome.runtime.sendMessage(patch
    ? { type: "update-blocking-settings", patch }
    : { type: "get-blocking-settings" }
  ).catch(() => null);
  if (request !== revision) return;

  if (response?.blockingSettings) {
    render(response.blockingSettings);
    return;
  }

  if (latest) render(latest);
  error.textContent = getMessage(patch ? "blockingSaveError" : "blockingLoadError");
  error.hidden = false;
}

ruleFields.addEventListener("change", ({ target }) => {
  if (target.dataset.rule) {
    loadSettings({ rules: { [target.dataset.rule]: target.checked } });
  }
});
for (const [button, rules] of presetButtons) {
  button.addEventListener("click", () => loadSettings({ rules }));
}
prepareLock.addEventListener("change", () => loadSettings({
  lockOnForceInstall: prepareLock.checked
}));
exportPolicy.addEventListener("click", () => {
  if (!latest) return;

  const json = JSON.stringify(createBlockingPolicy(latest.rules), null, 2) + "\n";
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const download = document.createElement("a");
  download.href = url;
  download.download = "youtube-mix-blocker-policy.json";
  download.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
  normalize: normalizeBrowsingImages
});
loadSettings();
