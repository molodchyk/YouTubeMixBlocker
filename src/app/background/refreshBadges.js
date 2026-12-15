// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { YOUTUBE_HOSTS } from "../../shared/youtubeSites.js";
import { getTabCounts } from "../../features/diagnostics/background/index.js";
import { updateBadge } from "../../features/stats/background/index.js";

// A preference change applies to all open YouTube tabs, including background
// tabs whose last detection predates a service-worker restart.
export async function refreshBadges(settings, activeTabId) {
  let tabIds;
  try {
    const tabs = await chrome.tabs.query({ url: YOUTUBE_HOSTS });
    tabIds = tabs.filter(tab => tab.status !== "loading" || !settings.showBadge)
      .map(tab => tab.id).filter(Number.isInteger);
  } catch {
    tabIds = activeTabId ? [activeTabId] : [];
  }
  const counts = settings.showBadge ? await getTabCounts(tabIds) : new Map();
  // A tab closing mid-update must not roll back a saved preference.
  await Promise.allSettled(tabIds.map(id => updateBadge(id, counts.get(id) || 0, settings)));
}
