// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { PAUSED_UNTIL_RESUMED } from "../../features/blocking-settings/core/pause.js";

export function formatNumber(value) {
  return new Intl.NumberFormat(document.documentElement.lang || undefined).format(value || 0);
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme || "system";
}

export function renderPopupStatus(elements, { active, pausedUntil, statsUnavailable, preset }, getMessage) {
  const paused = Boolean(pausedUntil);
  elements.status.toggleAttribute("data-active", active && !paused && !statsUnavailable);
  elements.status.toggleAttribute("data-paused", paused);
  elements.currentPagePanel.toggleAttribute("data-blocking-paused", paused);
  const linksOnly = preset === "links";
  elements.currentPagePanel.toggleAttribute("data-links-only", linksOnly);
  const countLabel = getMessage(paused || linksOnly ? "popupPreviouslyHidden" : "popupBlockedPlacements");
  if (elements.pageBlockedLabel.textContent !== countLabel) {
    elements.pageBlockedLabel.textContent = countLabel;
  }

  let status;
  if (pausedUntil === PAUSED_UNTIL_RESUMED) {
    status = getMessage("blockingPausedUntilResumed");
  } else if (paused) {
    const time = new Intl.DateTimeFormat(document.documentElement.lang || undefined, {
      hour: "numeric",
      minute: "2-digit"
    }).format(pausedUntil);
    status = getMessage("blockingPausedUntil", "", [time]);
  } else {
    const key = statsUnavailable ? "popupStatsUnavailable" :
      linksOnly ? "blockingCleanLinks" : active ? "popupStatus" : "appDescription";
    status = getMessage(key);
  }
  if (elements.status.textContent !== status) elements.status.textContent = status;
}
