// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { getMessage, sendPopupMessage } from "../../../platform/chrome/popup.js";
import {
  LINKS_ONLY_BLOCKING_RULES,
  STRICT_BLOCKING_RULES,
  blockingSettingsChanged,
  sameBlockingRules
} from "../core/model.js";
import { createPauseTimer, getActivePause } from "../core/pause.js";

export function connectBlockingSettingsShortcut({
  button,
  mode,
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
  const schedulePauseEnd = createPauseTimer(render);

  function getModeLabel({ rules, lockSource }) {
    if (lockSource) return "blockingModeLocked";
    if (sameBlockingRules(rules, STRICT_BLOCKING_RULES)) return "blockingModeStrict";
    if (sameBlockingRules(rules, LINKS_ONLY_BLOCKING_RULES)) return "blockingModeLinksOnly";
    return "blockingModeCustom";
  }

  function render() {
    const pausedUntil = getActivePause(latest?.pausedUntil);
    schedulePauseEnd(pausedUntil);
    pauseControls.classList.toggle("hidden", Boolean(latest?.lockSource));
    pauseOptions.classList.toggle("hidden", Boolean(pausedUntil) || !latest);
    pauseButton.toggleAttribute("data-paused", Boolean(pausedUntil));
    pauseButton.disabled = pending || !latest;
    timedButton.disabled = pauseButton.disabled;
    pauseButton.textContent = getMessage(pausedUntil ? "blockingResume" : "blockingPauseManual");
    pauseButton.setAttribute("aria-label", getMessage(pausedUntil ? "blockingResume" : "blockingPauseManualLabel"));
    if (latest) mode.textContent = getMessage(getModeLabel(latest));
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
  async function changePause(paused, untilResumed) {
    const request = ++revision;
    pending = true;
    pauseError.hidden = true;
    render();

    const response = await sendPopupMessage({ type: "set-blocking-paused", paused, untilResumed })
      .catch(() => null);
    pending = false;
    if (request === revision && response?.blockingSettings) latest = response.blockingSettings;
    pauseError.hidden = Boolean(response?.ok || response?.blockingSettings?.lockSource);
    render();
  }

  pauseButton.addEventListener("click", () => {
    const paused = !getActivePause(latest?.pausedUntil);
    pauseOptions.open = false;
    changePause(paused, paused);
  });
  timedButton.addEventListener("click", () => {
    pauseOptions.open = false;
    changePause(true, false);
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (blockingSettingsChanged(changes, area)) refreshSettings();
  });
  refreshSettings();
}
