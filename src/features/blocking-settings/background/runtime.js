// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  BLOCKING_PREFERENCES_KEY,
  getCustomRules,
  getPresetRules,
  normalizeBlockingRules,
  readBlockingRulePatch,
  sameBlockingRules
} from "../core/model.js";
import {
  BLOCKING_PAUSE_DURATION,
  PAUSED_UNTIL_RESUMED,
  getActivePause
} from "../core/pause.js";
import {
  getForceInstalledState,
  getManagedBlockingPolicy
} from "../../../platform/chrome/managedSettings.js";
import { createKeyedQueue } from "../../../shared/async/keyedQueue.js";

const queue = createKeyedQueue();

function savePreferences(preferences) {
  return chrome.storage.local.set({ [BLOCKING_PREFERENCES_KEY]: preferences });
}

async function readState() {
  const [stored, forceInstalled] = await Promise.all([
    chrome.storage.local.get(BLOCKING_PREFERENCES_KEY),
    getForceInstalledState()
  ]);
  const managed = forceInstalled ? await getManagedBlockingPolicy() : {};
  const original = stored[BLOCKING_PREFERENCES_KEY];
  const preferences = {
    rules: normalizeBlockingRules(original?.rules),
    lockOnForceInstall: original?.lockOnForceInstall === true
  };
  const custom = getCustomRules(original?.customRules);
  if (custom) preferences.customRules = custom;

  if (forceInstalled && preferences.lockOnForceInstall && managed.lockBlockingSettings !== false) {
    preferences.frozenRules = normalizeBlockingRules(original?.frozenRules || preferences.rules);
  }
  if (!preferences.frozenRules && managed.lockBlockingSettings !== true) {
    const deadline = getActivePause(original?.pausedUntil);
    if (deadline) preferences.pausedUntil = deadline;
  }
  if (
    Boolean(original?.frozenRules) !== Boolean(preferences.frozenRules) ||
    original?.pausedUntil !== preferences.pausedUntil
  ) {
    await savePreferences(preferences);
  }

  return { preferences, forceInstalled, managed };
}

function effectiveSettings({ preferences, forceInstalled, managed }) {
  const policyLock = managed.lockBlockingSettings === true;
  return {
    rules: policyLock
      ? normalizeBlockingRules(managed.blockingRules)
      : preferences.frozenRules || preferences.rules,
    forceInstalled,
    ...(!policyLock && !preferences.frozenRules && getPresetRules("custom", preferences)
      ? { hasCustomPreset: true } : {}),
    lockOnForceInstall: preferences.lockOnForceInstall,
    lockSource: policyLock ? "policy" : preferences.frozenRules ? "prepared" : null,
    pausedUntil: preferences.pausedUntil || 0
  };
}

export function getBlockingSettings() {
  return queue.run(BLOCKING_PREFERENCES_KEY, async () => effectiveSettings(await readState()));
}

export function updateBlockingSettings(patch) {
  return changeSettings(patch, null);
}

export function setBlockingPreset(preset) {
  if (typeof preset !== "string") return Promise.resolve({ ok: false });
  return changeSettings(null, preset);
}

function changeSettings(patch, preset) {
  return queue.run(BLOCKING_PREFERENCES_KEY, async () => {
    const state = await readState();
    const settings = effectiveSettings(state);
    const changesLock = typeof patch?.lockOnForceInstall === "boolean";
    if (settings.lockSource || (state.forceInstalled && changesLock)) {
      return { ok: false, blockingSettings: settings };
    }

    const rules = preset === null
      ? { ...settings.rules, ...readBlockingRulePatch(patch?.rules) }
      : getPresetRules(preset, state.preferences);
    if (!rules) return { ok: false, blockingSettings: settings };
    const next = {
      ...state.preferences,
      rules,
      lockOnForceInstall: changesLock ? patch.lockOnForceInstall : settings.lockOnForceInstall
    };
    // Keep a single reversible choice, including custom rules from older installs.
    const custom = getCustomRules(rules) || getCustomRules(settings.rules);
    if (custom) next.customRules = custom;
    if (
      next.lockOnForceInstall !== settings.lockOnForceInstall ||
      !sameBlockingRules(next.rules, settings.rules)
    ) {
      await savePreferences(next);
    }
    return {
      ok: true,
      blockingSettings: effectiveSettings({ ...state, preferences: next })
    };
  });
}

export function setBlockingPaused(paused, untilResumed = false) {
  return queue.run(BLOCKING_PREFERENCES_KEY, async () => {
    const state = await readState();
    const settings = effectiveSettings(state);
    if (settings.lockSource) return { ok: false, blockingSettings: settings };
    if (Boolean(settings.pausedUntil) !== paused) {
      if (paused) {
        state.preferences.pausedUntil = untilResumed
          ? PAUSED_UNTIL_RESUMED
          : Date.now() + BLOCKING_PAUSE_DURATION;
      } else {
        delete state.preferences.pausedUntil;
      }
      await savePreferences(state.preferences);
    }
    return { ok: true, blockingSettings: effectiveSettings(state) };
  });
}
