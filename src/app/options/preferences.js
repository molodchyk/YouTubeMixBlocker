// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { getMessage } from "../../platform/chrome/popup.js";
import { watchLocalPreference } from "../../platform/chrome/localPreference.js";

export function connectPreferenceControl({ control, error, key, normalize }) {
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
    control.disabled = saving;
    error.hidden = true;
  }, () => showError("blockingLoadError"));

  control.addEventListener("change", async () => {
    saving = true;
    control.disabled = true;
    error.hidden = true;
    try {
      await chrome.storage.local.set({ [key]: normalize(control[property]) });
    } catch (_error) {
      control[property] = saved;
      showError("blockingSaveError");
    } finally {
      saving = false;
      control.disabled = false;
    }
  });
}
