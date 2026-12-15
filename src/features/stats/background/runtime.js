// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  incrementBlockedStat,
  incrementUrlStat,
  normalizeSettings,
  normalizeStats
} from "../core/model.js";

let writeQueue = Promise.resolve();

export async function getStoredState() {
  const stored = await chrome.storage.local.get(["stats", "settings"]);

  return {
    stats: normalizeStats(stored.stats),
    settings: normalizeSettings(stored.settings)
  };
}

function updateStats(updater) {
  writeQueue = writeQueue.catch(() => {}).then(async () => {
    const { stats } = await getStoredState();
    const next = updater(stats);
    await chrome.storage.local.set({ stats: next });
    return next;
  });

  return writeQueue;
}

export function recordBlockedStat(surface) {
  return updateStats(stats => incrementBlockedStat(stats, surface));
}

export function recordUrlCleanedStat() {
  return updateStats(incrementUrlStat);
}

export async function updateSettings(nextSettings) {
  writeQueue = writeQueue.catch(() => {}).then(async () => {
    const { settings } = await getStoredState();
    const normalized = normalizeSettings({
      ...settings,
      ...(nextSettings || {})
    });

    await chrome.storage.local.set({ settings: normalized });
    return normalized;
  });
  return writeQueue;
}

export function resetStats() {
  writeQueue = writeQueue.catch(() => {}).then(async () => {
    const stats = normalizeStats();
    await chrome.storage.local.set({ stats });
    return stats;
  });
  return writeQueue;
}

export function initializeStoredState() {
  writeQueue = writeQueue.catch(() => {}).then(async () => {
    const state = await getStoredState();
    await chrome.storage.local.set(state);
    return state;
  });
  return writeQueue;
}

export async function updateBadge(tabId, count, savedSettings) {
  if (!tabId) return;

  const settings = savedSettings || (await getStoredState()).settings;
  if (!settings.showBadge || count === 0) {
    await chrome.action.setBadgeText({ tabId, text: "" });
    return;
  }

  await chrome.action.setBadgeBackgroundColor({ tabId, color: "#cc0000" });
  await chrome.action.setBadgeText({ tabId, text: String(count) });
}

export function clearBadge(tabId) {
  if (!tabId) return Promise.resolve();
  return chrome.action.setBadgeText({ tabId, text: "" });
}
