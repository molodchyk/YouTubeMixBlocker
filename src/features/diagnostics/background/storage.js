// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  createDefaultPageDiagnostics,
  normalizePageDiagnostics
} from "../core/model.js";

const LEGACY_COUNTS_KEY = "tabBlockedCounts";
const LEGACY_DETAILS_KEY = "tabBlockedDetails";
const DETAILS_PREFIX = "tabDiagnostics:";
const COUNT_PREFIX = "tabBlockedCount:";
const cache = new Map();
let writeQueue = Promise.resolve();

function enqueueWrite(task) {
  writeQueue = writeQueue.catch(() => {}).then(task);
  return writeQueue;
}

function detailsKey(tabId) {
  return `${DETAILS_PREFIX}${tabId}`;
}

function countKey(tabId) {
  return `${COUNT_PREFIX}${tabId}`;
}

async function getSession(keys) {
  if (!chrome.storage.session) return {};
  return chrome.storage.session.get(keys);
}

// One read for the requested tabs, without loading every tab's page evidence.
export async function getTabCounts(tabIds) {
  await writeQueue.catch(() => {});
  const missing = tabIds.filter(id => !cache.has(id));
  const stored = missing.length
    ? await getSession([...missing.map(countKey), LEGACY_COUNTS_KEY]).catch(() => ({}))
    : {};
  return new Map(tabIds.map(id => {
    const count = Number(cache.get(id)?.count ?? stored[countKey(id)] ?? stored[LEGACY_COUNTS_KEY]?.[id]);
    return [id, Number.isSafeInteger(count) && count > 0 ? count : 0];
  }));
}

export async function getPageDiagnostics(tabId) {
  if (!tabId) return createDefaultPageDiagnostics();
  if (cache.has(tabId)) return normalizePageDiagnostics(cache.get(tabId));

  await writeQueue.catch(() => {});
  const keys = [
    detailsKey(tabId),
    LEGACY_DETAILS_KEY,
    LEGACY_COUNTS_KEY
  ];
  const stored = await getSession(keys);
  const legacyDetails = stored[LEGACY_DETAILS_KEY]?.[String(tabId)];
  const details = normalizePageDiagnostics(
    stored[detailsKey(tabId)] || legacyDetails
  );
  const legacyCount = Number.parseInt(
    stored[LEGACY_COUNTS_KEY]?.[String(tabId)],
    10
  );

  if (
    details.count === 0 &&
    Number.isSafeInteger(legacyCount) &&
    legacyCount > 0
  ) {
    details.count = legacyCount;
    details.retention.totalUniqueListIds = Math.max(
      details.retention.totalUniqueListIds,
      legacyCount
    );
  }

  cache.set(tabId, details);
  return normalizePageDiagnostics(details);
}

export async function setPageDiagnostics(tabId, details) {
  if (!tabId) return;

  const normalized = normalizePageDiagnostics(details);
  cache.set(tabId, normalized);
  if (!chrome.storage.session) return;

  await enqueueWrite(async () => {
    const values = {
      [detailsKey(tabId)]: normalized
    };

    if (normalized.count > 0) {
      values[countKey(tabId)] = normalized.count;
      await chrome.storage.session.set(values);
    } else {
      await chrome.storage.session.set(values);
      await chrome.storage.session.remove(countKey(tabId));
    }
  });
}

export async function clearPageDiagnostics(tabId, nextDetails) {
  if (!tabId) return;

  if (nextDetails) {
    await setPageDiagnostics(tabId, nextDetails);
    return;
  }

  cache.delete(tabId);
  if (!chrome.storage.session) return;

  await enqueueWrite(() => chrome.storage.session.remove([
    detailsKey(tabId),
    countKey(tabId)
  ]));
}

export async function clearAllPageDiagnostics() {
  await writeQueue.catch(() => {});
  const stored = await getSession(null);
  const storedTabIds = Object.keys(stored)
    .filter(key => key.startsWith(DETAILS_PREFIX))
    .map(key => Number(key.slice(DETAILS_PREFIX.length)))
    .filter(Number.isInteger);
  const tabIds = [...new Set([...cache.keys(), ...storedTabIds])];
  const keys = Object.keys(stored).filter(key => (
    key === LEGACY_COUNTS_KEY ||
    key === LEGACY_DETAILS_KEY ||
    key.startsWith(DETAILS_PREFIX) ||
    key.startsWith(COUNT_PREFIX)
  ));

  cache.clear();
  if (chrome.storage.session && keys.length > 0) {
    await enqueueWrite(() => chrome.storage.session.remove(keys));
  }
  return tabIds;
}
