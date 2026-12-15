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

  // src/shared/youtubeSites.js
  var DESKTOP_ORIGIN = "https://www.youtube.com";
  var MOBILE_ORIGIN = "https://m.youtube.com";
  var YOUTUBE_HOSTS = [DESKTOP_ORIGIN + "/*", MOBILE_ORIGIN + "/*"];
  function isYouTubePage(url) {
    return !url.username && !url.password && !url.port && (url.protocol === "https:" && (url.origin === DESKTOP_ORIGIN || url.origin === MOBILE_ORIGIN) || url.protocol === "http:" && url.hostname === "www.youtube.com");
  }
  function parseYouTubePage(value) {
    try {
      const url = new URL(value);
      return isYouTubePage(url) ? url : null;
    } catch {
      return null;
    }
  }

  // src/platform/chrome/mobileAccess.js
  var MOBILE_ACCESS = {
    origins: [MOBILE_ORIGIN + "/*"],
    permissions: ["scripting"]
  };
  function claimDocumentPart(part, world = globalThis) {
    const marker = /* @__PURE__ */ Symbol.for("ymb." + part);
    if (!parseYouTubePage(world.location?.href) || world[marker]) return false;
    world[marker] = true;
    return true;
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
  if (claimDocumentPart("images")) {
    if (!document.documentElement) observer.observe(document, { childList: true });
    watchLocalPreference(BROWSING_IMAGES_KEY, updateImageMode, () => updateImageMode());
  }
})();
