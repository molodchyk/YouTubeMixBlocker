// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { watchLocalPreference } from "../../../platform/chrome/localPreference.js";
import { claimDocumentPart } from "../../../platform/chrome/mobileAccess.js";
import { BROWSING_IMAGES_KEY, normalizeBrowsingImages } from "../preferences.js";

let mode;
const observer = new MutationObserver(applyImageMode);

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
