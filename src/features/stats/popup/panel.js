// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export function renderStatsPanel(state, elements, formatNumber, applyTheme) {
  const stats = state.stats || {};
  const settings = state.settings || {};
  const bySurface = stats.blockedBySurface || {};

  elements.totalBlocked.textContent = formatNumber(stats.totalBlocked);
  elements.urlsCleaned.textContent = formatNumber(stats.urlsCleaned);
  elements.recommendationsBlocked.textContent = formatNumber(
    bySurface.recommendations
  );
  elements.searchBlocked.textContent = formatNumber(bySurface.search);
  elements.watchSidebarBlocked.textContent = formatNumber(bySurface.watchSidebar);
  elements.endScreenBlocked.textContent = formatNumber(bySurface.endScreen);
  elements.showBadge.checked = Boolean(settings.showBadge);
  elements.showDetailedCounters.checked = Boolean(settings.showDetailedCounters);
  elements.theme.value = settings.theme || "system";

  applyTheme(settings.theme);
  elements.details.classList.toggle("hidden", !settings.showDetailedCounters);
}
