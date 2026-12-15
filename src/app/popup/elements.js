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
    pageBlockedLabel: document.getElementById("pageBlockedLabel"),
    quickVideo: document.getElementById("quickVideo"),
    quickVideoTitle: document.getElementById("quickVideoTitle"),
    pageUniqueLists: document.getElementById("pageUniqueLists"),
    cleanedWatchLink: document.getElementById("cleanedWatchLink"),
    pageSurfaceBreakdown: document.getElementById("pageSurfaceBreakdown"),
    manualCaptureStatus: document.getElementById("manualCaptureStatus"),
    pageLog: document.getElementById("pageLog"),
    copyPageLog: document.getElementById("copyPageLog"),
    feedbackGmail: document.getElementById("feedbackGmail"),
    feedbackOutlook: document.getElementById("feedbackOutlook"),
    feedbackAddress: document.getElementById("feedbackAddress"),
    reportMissedMix: document.getElementById("reportMissedMix"),
    recommendationsBlocked: document.getElementById("recommendationsBlocked"),
    searchBlocked: document.getElementById("searchBlocked"),
    watchSidebarBlocked: document.getElementById("watchSidebarBlocked"),
    endScreenBlocked: document.getElementById("endScreenBlocked"),
    details: document.getElementById("details"),
    theme: document.getElementById("theme"),
    showBadge: document.getElementById("showBadge"),
    showDetailedCounters: document.getElementById("showDetailedCounters"),
    resetCounters: document.getElementById("resetCounters"),
    settingsSaveError: document.getElementById("settingsSaveError")
  };
}
