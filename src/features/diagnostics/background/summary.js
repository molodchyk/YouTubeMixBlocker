// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

// Keep DOM evidence and scan samples out of routine counter updates.
function summarizeCard(event) {
  const { eventId, surface, videoId, listId, label, triggerLink, card } = event;
  const position = event.position || card?.position;
  return {
    eventId, surface, videoId, listId, label,
    url: event.url || triggerLink?.url || card?.primaryLink?.url,
    position: position && { slot: position.slot, totalSlots: position.totalSlots },
    triggerLink: triggerLink && {
      videoId: triggerLink.videoId,
      ariaLabel: triggerLink.ariaLabel
    },
    card: card && {
      title: card.title,
      primaryVideoId: card.primaryVideoId,
      primaryLink: card.primaryLink && { videoId: card.primaryLink.videoId }
    }
  };
}

export function summarizePage(details) {
  const { session, page, events, userIssues } = details;
  return {
    diagnosticContext: {
      session: session && { id: session.id },
      page: page && { url: page.url, pathname: page.pathname }
    },
    currentPageBlocked: details.count,
    currentPageBlockedPlacements: details.placements,
    currentPageBlockedBySurface: details.bySurface,
    currentPageBlockedItems: events.filter(event => event.type === "card-blocked").map(summarizeCard),
    currentPageUrlCleanEvents: events
      .filter(event => event.type === "url-cleaned")
      .map(({ cleanedUrl }) => ({ cleanedUrl })),
    currentPageUserIssues: userIssues.map(({ type, targetEventId, capture }) => ({
      type,
      targetEventId,
      capture: capture && {
        status: capture.status,
        summary: { likelyCandidates: capture.summary?.likelyCandidates }
      }
    }))
  };
}
