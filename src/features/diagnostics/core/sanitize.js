// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export function cloneDiagnosticValue(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

export function sanitizeDiagnosticValue(value, depth = 0) {
  if (value == null || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") return value.slice(0, 1500);
  if (depth >= 9) return "[depth-limited]";

  if (Array.isArray(value)) {
    return value
      .slice(0, 100)
      .map(item => sanitizeDiagnosticValue(item, depth + 1));
  }

  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 120)
        .map(([key, item]) => [
          String(key).slice(0, 120),
          sanitizeDiagnosticValue(item, depth + 1)
        ])
    );
  }

  return String(value).slice(0, 1500);
}
