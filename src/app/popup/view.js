// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export function formatNumber(value) {
  return new Intl.NumberFormat().format(value || 0);
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme || "system";
}
