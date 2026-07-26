// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export function createNavigationScanGate() {
  let sequence = 0;
  let activeGeneration = 0;
  let deferredHealth = {};

  return {
    begin() {
      sequence += 1;
      activeGeneration = sequence;
      deferredHealth = {};
      return activeGeneration;
    },
    complete(generation) {
      if (generation !== activeGeneration) return null;

      const health = deferredHealth;
      activeGeneration = 0;
      deferredHealth = {};
      return health;
    },
    defer(health = {}) {
      if (!activeGeneration) return false;

      for (const [key, value] of Object.entries(health)) {
        const count = Number(value);
        if (Number.isFinite(count)) {
          deferredHealth[key] = (Number(deferredHealth[key]) || 0) + count;
        }
      }
      return true;
    },
    isCurrent(generation) {
      return Boolean(activeGeneration) && generation === activeGeneration;
    }
  };
}

export async function finishNavigationScan({
  isCurrentNavigation,
  cleanCurrentMixUrl,
  resetPending,
  scanForMixes
}) {
  if (!isCurrentNavigation()) return false;
  if (await cleanCurrentMixUrl()) return false;
  if (!isCurrentNavigation()) return false;

  const pendingHealth = resetPending() || {};
  scanForMixes(pendingHealth);
  return true;
}
