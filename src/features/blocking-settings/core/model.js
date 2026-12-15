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

export function getBlockingPreset(rules) {
  if (sameBlockingRules(rules, STRICT_BLOCKING_RULES)) return "strict";
  if (sameBlockingRules(rules, LINKS_ONLY_BLOCKING_RULES)) return "links";
  return "custom";
}

export function getCustomRules(value) {
  const rules = readBlockingRulePatch(value);
  if (Object.keys(rules).length !== Object.keys(STRICT_BLOCKING_RULES).length) return null;
  return getBlockingPreset(rules) === "custom" ? rules : null;
}

export function getPresetRules(preset, preferences) {
  if (preset === "strict") return STRICT_BLOCKING_RULES;
  if (preset === "links") return LINKS_ONLY_BLOCKING_RULES;
  if (preset === "custom") {
    return getCustomRules(preferences.rules) || getCustomRules(preferences.customRules);
  }
  return null;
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
