// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { DESKTOP_ORIGIN, MOBILE_ORIGIN, isYouTubeLink, parseYouTubePage } from "../../../shared/youtubeSites.js";

function boundedText(value, limit) {
  return String(value || "").slice(0, limit);
}

export function createBoundedActiveTab(activeTab) {
  if (!activeTab) return null;

  return {
    title: boundedText(activeTab.title, 240),
    url: boundedText(activeTab.url, 1000)
  };
}

export function createPageLog({
  state,
  activeTab,
  manifest,
  createdAt = new Date().toISOString()
}) {
  const safeState = state || {};
  const context = safeState.diagnosticContext || {};
  const byListId = safeState.currentPageBlockedByListId || {};
  const bySurface = safeState.currentPageBlockedBySurface || {};
  const events = Array.isArray(safeState.currentPageDiagnosticEvents)
    ? [...safeState.currentPageDiagnosticEvents]
    : [];

  events.sort((left, right) => {
    const leftStorageSequence = Number(left.storageSequence) || 0;
    const rightStorageSequence = Number(right.storageSequence) || 0;
    if (leftStorageSequence !== rightStorageSequence) {
      return leftStorageSequence - rightStorageSequence;
    }

    const leftSequence = Number(left.sequence) || 0;
    const rightSequence = Number(right.sequence) || 0;

    if (leftSequence !== rightSequence) return leftSequence - rightSequence;
    return String(left.observedAt || "").localeCompare(String(right.observedAt || ""));
  });

  return {
    schemaVersion: safeState.diagnosticSchemaVersion || 2,
    createdAt,
    extension: context.build || {
      version: manifest?.version || "",
      versionName: manifest?.version_name || manifest?.version || "",
      distribution: "unknown"
    },
    activeTab: createBoundedActiveTab(activeTab),
    session: context.session || null,
    environment: {
      browser: context.browser || null,
      page: context.page || null,
      communication: context.communication || null
    },
    summary: {
      blockedPlacements: safeState.currentPageBlockedPlacements || 0,
      uniqueMixLists: safeState.currentPageBlocked ||
        Object.keys(byListId).length,
      blockedPlacementsBySurface: bySurface,
      blockedPlacementsByListId: byListId,
      duplicatePlacements: Object.fromEntries(
        Object.entries(byListId).filter(([, value]) => value.count > 1)
      )
    },
    scanHealth: safeState.currentPageScanHealth || {},
    retention: safeState.currentPageRetention || {},
    userIssues: safeState.currentPageUserIssues || [],
    events,
    unblockedCandidates: safeState.currentPageUnblockedCandidates || [],
    lifetimeStats: safeState.stats || {},
    settings: safeState.settings || {},
    privacyNotice: "This voluntary local export can contain YouTube URLs, visible card text, bounded DOM structure, browser/build details, counters, and settings. Review it before sharing."
  };
}

export function getEventTitle(event) {
  return event?.card?.title ||
    event?.label ||
    event?.listId ||
    event?.triggerLink?.ariaLabel ||
    "Mix";
}

export function hasCleanedWatchLink(state) {
  const page = state.diagnosticContext?.page;
  const events = state.currentPageUrlCleanEvents;
  if (page?.pathname !== "/watch" || !page.url || !Array.isArray(events)) {
    return false;
  }

  return events.some(event => {
    try {
      return new URL(event.cleanedUrl, page.url).href === page.url;
    } catch (_error) {
      return false;
    }
  });
}

export function getStandaloneVideoUrl(event) {
  const ids = new Set([
    event?.videoId,
    event?.triggerLink?.videoId,
    event?.card?.primaryVideoId,
    event?.card?.primaryLink?.videoId
  ].filter(Boolean));
  const [id] = ids;
  if (ids.size !== 1 || typeof id !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(id)) return "";
  // Build a new destination. Only an unambiguous time on the same watch link is useful.
  const raw = event.url || event.triggerLink?.url || event.card?.primaryLink?.url;
  const page = parseYouTubePage(event.pageUrl) || parseYouTubePage(raw);
  const origin = page?.origin === MOBILE_ORIGIN ? MOBILE_ORIGIN : DESKTOP_ORIGIN;
  const destination = `${origin}/watch?v=${id}`;
  if (!raw) return destination;
  try {
    const url = new URL(raw, origin);
    if (!isYouTubeLink(url) || url.pathname !== "/watch") return destination;
    const videos = url.searchParams.getAll("v");
    if (videos.some(value => value !== id)) return "";
    const times = url.searchParams.getAll("t");
    if (videos.length === 1 && times.length === 1 &&
        /^(?:\d{1,7}|(?=\d)(?:\d{1,3}h)?(?:\d{1,4}m)?(?:\d{1,7}s)?)$/.test(times[0])) {
      return destination + "&t=" + times[0];
    }
  } catch {
    // Missing or truncated evidence never becomes a navigation target.
  }
  return destination;
}

export function getQuickVideo(events) {
  let choice = null;
  for (const event of events) {
    const url = getStandaloneVideoUrl(event);
    if (!url) continue;
    if (choice && choice.url !== url) return null;
    const title = getEventTitle(event);
    if (!choice || choice.generic) {
      choice = { url, title, generic: title === event.listId || title === "Mix" };
    }
  }
  return choice && !choice.generic ? { url: choice.url, title: choice.title } : null;
}

export function isEventMarked(userIssues, eventId) {
  return (userIssues || []).some(issue => (
    issue.type === "incorrectly-blocked" &&
    issue.targetEventId === eventId
  ));
}
