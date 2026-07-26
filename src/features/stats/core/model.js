// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export const DEFAULT_STATS = {
  totalBlocked: 0,
  blockedBySurface: {
    recommendations: 0,
    search: 0,
    watchSidebar: 0,
    endScreen: 0
  },
  urlsCleaned: 0
};

export const DEFAULT_SETTINGS = {
  showBadge: false,
  showDetailedCounters: true,
  theme: "system"
};

export function normalizeStats(stats) {
  return {
    ...DEFAULT_STATS,
    ...(stats || {}),
    blockedBySurface: {
      ...DEFAULT_STATS.blockedBySurface,
      ...(stats?.blockedBySurface || {})
    }
  };
}

export function normalizeSettings(settings) {
  return {
    ...DEFAULT_SETTINGS,
    ...(settings || {})
  };
}

export function incrementBlockedStat(stats, surface) {
  const next = normalizeStats(stats);
  const safeSurface = Object.hasOwn(next.blockedBySurface, surface)
    ? surface
    : "recommendations";

  next.totalBlocked += 1;
  next.blockedBySurface[safeSurface] += 1;
  return next;
}

export function incrementUrlStat(stats) {
  const next = normalizeStats(stats);
  next.urlsCleaned += 1;
  return next;
}
