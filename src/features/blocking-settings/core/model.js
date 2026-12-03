// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export const BLOCKING_PREFERENCES_KEY = "blockingPreferences";

export const STRICT_BLOCKING_RULES = Object.freeze({
  recommendations: true,
  search: true,
  watchSidebar: true,
  endScreen: true,
  cleanMixLinks: true,
  hidePlaylistCards: false
});

export const PAUSED_BLOCKING_RULES = Object.freeze(
  Object.fromEntries(Object.keys(STRICT_BLOCKING_RULES).map(key => [key, false]))
);

export const LINKS_ONLY_BLOCKING_RULES = Object.freeze({
  ...PAUSED_BLOCKING_RULES,
  cleanMixLinks: true
});

export function readBlockingRulePatch(value) {
  const patch = {};
  for (const key of Object.keys(STRICT_BLOCKING_RULES)) {
    if (typeof value?.[key] === "boolean") patch[key] = value[key];
  }
  return patch;
}

export function normalizeBlockingRules(value) {
  return { ...STRICT_BLOCKING_RULES, ...readBlockingRulePatch(value) };
}

export function sameBlockingRules(first, second) {
  return Object.keys(STRICT_BLOCKING_RULES)
    .every(key => first[key] === second[key]);
}

export function createBlockingPolicy(rules) {
  return { lockBlockingSettings: true, blockingRules: normalizeBlockingRules(rules) };
}

export function blockingSettingsChanged(changes, area) {
  return (area === "local" && Object.hasOwn(changes, BLOCKING_PREFERENCES_KEY)) ||
    (area === "managed" && (
      Object.hasOwn(changes, "blockingRules") ||
      Object.hasOwn(changes, "lockBlockingSettings")
    ));
}
