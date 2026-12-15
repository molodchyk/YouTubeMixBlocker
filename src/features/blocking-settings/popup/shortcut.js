// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { getMessage, sendPopupMessage } from "../../../platform/chrome/popup.js";
import {
  blockingSettingsChanged,
  getBlockingPreset
} from "../core/model.js";
import { createPauseTimer, getActivePause } from "../core/pause.js";

const modeKeys = {
  strict: "blockingModeStrict",
  links: "blockingModeLinksOnly",
  custom: "blockingModeCustom"
};

export function connectBlockingSettingsShortcut({
  button, mode, presets, pauseButton, pauseControls,
  pauseOptions, timedButton, pauseError, onPauseChanged
}) {
  let latest;
  let pending = false;
  let revision = 0;
  let reloadAfterChange = false;
  const schedulePauseEnd = createPauseTimer(render);
  const presetButtons = presets.querySelectorAll("[data-preset]");
  const menuToggle = pauseOptions.querySelector("summary");

  function render() {
    const pausedUntil = getActivePause(latest?.pausedUntil);
    const locked = Boolean(latest?.lockSource);
    const current = latest && getBlockingPreset(latest.rules);
    schedulePauseEnd(pausedUntil);
    pauseControls.classList.toggle("hidden", locked);
    pauseOptions.classList.toggle("hidden", Boolean(pausedUntil) || !latest);
    if (pausedUntil || locked) pauseOptions.open = false;
    pauseButton.toggleAttribute("data-paused", Boolean(pausedUntil));
    pauseButton.disabled = pending || !latest || locked;
    timedButton.disabled = pauseButton.disabled;
    pauseButton.textContent = getMessage(pausedUntil ? "blockingResume" : "blockingPauseManual");
    pauseButton.setAttribute("aria-label", getMessage(pausedUntil ? "blockingResume" : "blockingPauseManualLabel"));
    if (latest) mode.textContent = getMessage(locked ? "blockingModeLocked" : modeKeys[current]);
    presets.hidden = locked || !latest || Boolean(pausedUntil);
    for (const option of presetButtons) {
      const preset = option.dataset.preset;
      option.hidden = preset === "custom" && current !== preset && !latest?.hasCustomPreset;
      option.setAttribute("aria-pressed", String(current === preset));
      option.setAttribute("aria-disabled", String(locked || pending || !latest));
    }
    onPauseChanged(pausedUntil, current);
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
    render();
  }

  async function change(message) {
    if (pending || !latest || latest.lockSource) return;
    revision++;
    pending = true;
    pauseError.hidden = true;
    pauseOptions.open = false;
    render();
    let response;
    try {
      response = await sendPopupMessage(message);
      if (response?.blockingSettings) latest = response.blockingSettings;
    } catch {
      reloadAfterChange = true;
    } finally {
      pending = false;
      if (!response?.ok && !latest.lockSource) showError("blockingSaveError");
      render();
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
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !pauseOptions.open) return;
    event.preventDefault();
    pauseOptions.open = false;
    menuToggle.focus();
  });
  for (const type of ["pointerdown", "focusin"]) {
    document.addEventListener(type, event => {
      if (pauseOptions.open && !pauseOptions.contains(event.target)) pauseOptions.open = false;
    });
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (blockingSettingsChanged(changes, area)) refreshSettings();
  });
  refreshSettings();
}
