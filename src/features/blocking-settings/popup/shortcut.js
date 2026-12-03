// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { getMessage, sendPopupMessage } from "../../../platform/chrome/popup.js";
import {
  STRICT_BLOCKING_RULES,
  blockingSettingsChanged,
  sameBlockingRules
} from "../core/model.js";
import { createPauseTimer, getActivePauseDeadline } from "../core/pause.js";

export function connectBlockingSettingsShortcut({
  button,
  mode,
  pauseButton,
  pauseError,
  onPauseChanged
}) {
  let latest;
  let pending = false;
  let revision = 0;
  const schedulePauseEnd = createPauseTimer(render);

  function render() {
    const pausedUntil = getActivePauseDeadline(latest?.pausedUntil);
    schedulePauseEnd(pausedUntil);
    pauseButton.classList.toggle("hidden", Boolean(latest?.lockSource));
    pauseButton.toggleAttribute("data-paused", Boolean(pausedUntil));
    pauseButton.disabled = pending || !latest;
    pauseButton.textContent = getMessage(pausedUntil ? "blockingResume" : "blockingPause");
    if (latest) {
      const strict = sameBlockingRules(latest.rules, STRICT_BLOCKING_RULES);
      const label = latest.lockSource ? "blockingModeLocked"
        : strict ? "blockingModeStrict" : "blockingModeCustom";
      mode.textContent = getMessage(label);
    }
    onPauseChanged(pausedUntil);
  }

  async function refreshSettings() {
    const request = ++revision;
    const response = await sendPopupMessage({ type: "get-blocking-settings" })
      .catch(() => null);
    if (request !== revision || !response?.ok) return;

    latest = response.blockingSettings;
    render();
  }

  button.addEventListener("click", () => chrome.runtime.openOptionsPage().catch(() => {}));
  pauseButton.addEventListener("click", async () => {
    const request = ++revision;
    const paused = !getActivePauseDeadline(latest?.pausedUntil);
    pending = true;
    pauseError.hidden = true;
    render();

    const response = await sendPopupMessage({ type: "set-blocking-paused", paused })
      .catch(() => null);
    pending = false;
    if (request === revision && response?.blockingSettings) latest = response.blockingSettings;
    pauseError.hidden = Boolean(response?.ok || response?.blockingSettings?.lockSource);
    render();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (blockingSettingsChanged(changes, area)) refreshSettings();
  });
  refreshSettings();
}
