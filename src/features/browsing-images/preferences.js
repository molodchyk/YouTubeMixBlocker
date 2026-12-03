// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export const BROWSING_IMAGES_KEY = "browsingImagesMode";

export function normalizeBrowsingImages(value) {
  return value === "blur" || value === "hide" ? value : "normal";
}
