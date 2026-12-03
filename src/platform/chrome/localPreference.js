// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export function watchLocalPreference(key, onChange, onError) {
  let receivedChange = false;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !Object.hasOwn(changes, key)) return;
    receivedChange = true;
    onChange(changes[key].newValue);
  });
  chrome.storage.local.get(key).then(values => {
    if (!receivedChange) onChange(values[key]);
  }, () => {
    if (!receivedChange) onError?.();
  });
}
