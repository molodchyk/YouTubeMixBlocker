// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { getMessage } from "../../platform/chrome/popup.js";
import { watchLocalPreference } from "../../platform/chrome/localPreference.js";

export function watchTheme() {
  watchLocalPreference("settings", value => {
    const theme = value?.theme;
    document.documentElement.dataset.theme = ["light", "dark"].includes(theme) ? theme : "system";
  });
}

export function downloadPolicy(policy, filename) {
  const json = JSON.stringify(policy, null, 2) + "\n";
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const download = document.createElement("a");
  download.href = url;
  download.download = filename;
  download.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function connectPreferenceControl({ control, error, key, normalize, preview = () => {} }) {
  const property = control.type === "checkbox" ? "checked" : "value";
  let saved = normalize(undefined);
  let saving = false;

  function showError(message) {
    error.textContent = getMessage(message);
    error.hidden = false;
  }

  watchLocalPreference(key, value => {
    saved = normalize(value);
    control[property] = saved;
    preview(saved);
    control.disabled = saving;
    error.hidden = true;
  }, () => showError("blockingLoadError"));

  control.addEventListener("change", async () => {
    const focused = document.activeElement === control;
    const next = normalize(control[property]);
    preview(next);
    saving = true;
    control.disabled = true;
    error.hidden = true;
    try {
      await chrome.storage.local.set({ [key]: next });
    } catch (_error) {
      control[property] = saved;
      preview(saved);
      showError("blockingSaveError");
    } finally {
      saving = false;
      control.disabled = false;
      if (focused && document.activeElement === document.body) control.focus({ preventScroll: true });
    }
  });
}
