// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

// Keep the preview responsive, but restore the authoritative state on a failed write.
export function connectPopupPreferences({ elements, applyTheme, getMessage, getTabId, send, render, restore }) {
  const { theme, showBadge, showDetailedCounters, resetCounters, settingsSaveError } = elements;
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
      render(state);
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
      if (control === theme) applyTheme(value);
      save({ type: "update-settings", settings: { [key]: value } });
    });
  }
  resetCounters.addEventListener("click", () => {
    if (window.confirm(getMessage("popupResetConfirm", "Reset all YouTube Mix Blocker counters?"))) {
      save({ type: "reset-stats" });
    }
  });
}
