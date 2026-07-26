// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export function getPopupElements() {
  return {
    status: document.getElementById("status"),
    currentPagePanel: document.getElementById("currentPagePanel"),
    totalBlocked: document.getElementById("totalBlocked"),
    urlsCleaned: document.getElementById("urlsCleaned"),
    currentPageBlocked: document.getElementById("currentPageBlocked"),
    currentPageEmpty: document.getElementById("currentPageEmpty"),
    currentPageItems: document.getElementById("currentPageItems"),
    pageBlockedPlacements: document.getElementById("pageBlockedPlacements"),
    pageSurfaceBreakdown: document.getElementById("pageSurfaceBreakdown"),
    manualCaptureStatus: document.getElementById("manualCaptureStatus"),
    copyPageLog: document.getElementById("copyPageLog"),
    reportMissedMix: document.getElementById("reportMissedMix"),
    recommendationsBlocked: document.getElementById("recommendationsBlocked"),
    searchBlocked: document.getElementById("searchBlocked"),
    watchSidebarBlocked: document.getElementById("watchSidebarBlocked"),
    endScreenBlocked: document.getElementById("endScreenBlocked"),
    details: document.getElementById("details"),
    theme: document.getElementById("theme"),
    showBadge: document.getElementById("showBadge"),
    showDetailedCounters: document.getElementById("showDetailedCounters"),
    resetCounters: document.getElementById("resetCounters")
  };
}
