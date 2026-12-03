// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk
(() => {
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

  // src/features/browsing-images/preferences.js
  var BROWSING_IMAGES_KEY = "browsingImagesMode";
  function normalizeBrowsingImages(value) {
    return value === "blur" || value === "hide" ? value : "normal";
  }

  // src/features/browsing-images/content/index.js
  var mode;
  var observer = new MutationObserver(applyImageMode);
  function applyImageMode() {
    const root = document.documentElement;
    if (!root || !mode) return;
    root.dataset.ymbBrowsingImages = mode;
    observer.disconnect();
  }
  function updateImageMode(value) {
    mode = normalizeBrowsingImages(value);
    applyImageMode();
  }
  if (!document.documentElement) observer.observe(document, { childList: true });
  watchLocalPreference(BROWSING_IMAGES_KEY, updateImageMode, () => updateImageMode());
})();
