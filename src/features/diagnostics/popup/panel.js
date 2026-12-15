// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  getEventTitle,
  getQuickVideo,
  getStandaloneVideoUrl,
  hasCleanedWatchLink,
  isEventMarked
} from "./model.js";

const surfaceOrder = ["watchSidebar", "endScreen", "recommendations", "search"];

function getSurfaceLabel(surface, getMessage) {
  const keys = {
    recommendations: "popupRecommendations",
    search: "popupSearchResults",
    watchSidebar: "popupWatchSidebar",
    endScreen: "popupEndScreen"
  };

  return getMessage(keys[surface]) || surface;
}

function getPositionText(position, getMessage) {
  if (!position?.slot) return "";
  return `${getMessage("popupSlotLabel", "slot")} ` +
    `${position.slot}/${position.totalSlots || "?"}`;
}

function getEventMeta(event, getMessage) {
  const position = getPositionText(
    event.position || event.card?.position,
    getMessage
  );
  return [getSurfaceLabel(event.surface, getMessage), position].filter(Boolean).join(" · ");
}

function renderSurfaceBreakdown(bySurface, elements, getMessage, formatNumber) {
  elements.pageSurfaceBreakdown.replaceChildren();

  surfaceOrder
    .map(surface => [surface, bySurface[surface] || 0])
    .filter(([, count]) => count > 0)
    .forEach(([surface, count]) => {
      const chip = document.createElement("span");
      const label = document.createElement("span");
      const value = document.createElement("strong");

      chip.className = "surface-chip";
      label.textContent = getSurfaceLabel(surface, getMessage);
      value.textContent = formatNumber(count);
      chip.append(label, value);
      elements.pageSurfaceBreakdown.append(chip);
    });

  elements.pageSurfaceBreakdown.classList.toggle(
    "hidden",
    !elements.pageSurfaceBreakdown.childElementCount
  );
}

function createIssueButton(event, getMessage, onIssue) {
  const button = document.createElement("button");
  button.className = "page-item-report";
  button.type = "button";
  button.addEventListener("click", async () => {
    if (button.getAttribute("aria-disabled") === "true") return;
    button.setAttribute("aria-disabled", "true");
    try {
      await onIssue({
        type: "incorrectly-blocked",
        targetEventId: event.eventId,
        createdAt: new Date().toISOString()
      });
    } finally {
      if (!button.hasAttribute("data-marked")) button.setAttribute("aria-disabled", "false");
    }
  });
  return button;
}

const mountedRows = new WeakMap();

function renderQuickVideo(events, elements) {
  const { quickVideo, quickVideoTitle } = elements;
  if (!quickVideo) return;
  const choice = getQuickVideo(events);
  quickVideo.hidden = !choice;
  if (!choice) {
    quickVideo.removeAttribute("href");
    quickVideoTitle.textContent = "";
    return;
  }
  quickVideo.href = choice.url;
  quickVideoTitle.textContent = choice.title;
}

function renderBlockedEvents(events, userIssues, elements, getMessage, onIssue) {
  // Keep the focused action and scroll position when a live counter update arrives.
  const list = elements.currentPageItems;
  const prior = mountedRows.get(list) || new Map();
  const rows = new Map();
  renderQuickVideo(events, elements);

  events.forEach((event, index) => {
    const titleText = getEventTitle(event);
    const metaText = getEventMeta(event, getMessage);
    const videoUrl = getStandaloneVideoUrl(event);
    const key = JSON.stringify([event.eventId || index, titleText, metaText, videoUrl]);
    let row = prior.get(key);
    if (!row) {
      const item = document.createElement("li");
      const title = document.createElement("bdi");
      title.className = "page-item-title";
      title.textContent = titleText;
      item.append(title);
      if (metaText) {
        const meta = document.createElement("span");
        meta.className = "page-item-meta";
        meta.textContent = metaText;
        item.append(meta);
      }
      const actions = document.createElement("div");
      actions.className = "page-item-actions";
      if (videoUrl) {
        const link = document.createElement("a");
        link.className = "page-item-open";
        link.href = videoUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = getMessage("popupOpenVideo");
        link.setAttribute("aria-label", link.textContent + " · " + titleText);
        actions.append(link);
      }
      const button = createIssueButton(event, getMessage, onIssue);
      actions.append(button);
      item.append(actions);
      row = { item, button };
    }
    const marked = isEventMarked(userIssues, event.eventId);
    const label = getMessage(marked ? "popupIssueMarked" : "popupMarkIncorrect");
    if (row.button.textContent !== label) {
      row.button.textContent = label;
      row.button.setAttribute("aria-label", label + " · " + titleText);
      row.button.toggleAttribute("data-marked", marked);
      row.button.setAttribute("aria-disabled", String(marked));
    }
    rows.set(key, row);
  });
  for (const [key, row] of prior) if (!rows.has(key)) row.item.remove();
  let index = 0;
  for (const { item } of rows.values()) {
    const at = list.children[index++];
    if (at !== item) list.insertBefore(item, at || null);
  }
  mountedRows.set(list, rows);
}

function renderManualCaptureStatus(
  userIssues,
  elements,
  getMessage,
  isCapturePending,
  captureMessageKey
) {
  const issue = userIssues.find(item => item.type === "missed-visible-mix");
  const capture = issue?.capture;
  const captureReady = capture?.status === "captured";
  elements.pageLog.toggleAttribute("data-capture-ready", captureReady);
  elements.reportMissedMix.classList.toggle("hidden", captureReady);

  if (isCapturePending) {
    elements.manualCaptureStatus.textContent = getMessage(
      "popupCapturingEvidence"
    );
    elements.manualCaptureStatus.classList.remove("hidden");
    elements.reportMissedMix.disabled = true;
    return;
  }

  if (captureMessageKey) {
    elements.manualCaptureStatus.textContent = getMessage(captureMessageKey);
    elements.manualCaptureStatus.classList.remove("hidden");
    elements.reportMissedMix.disabled = false;
    return;
  }

  let message = "";

  if (captureReady) {
    message = Number(capture.summary?.likelyCandidates) > 0
      ? getMessage("popupEvidenceCaptured")
      : getMessage("popupContextCaptured");
  } else if (capture?.status === "empty") {
    message = getMessage("popupNoVisibleCards");
  } else if (capture?.status === "unavailable") {
    message = getMessage("popupCaptureUnavailable");
  } else if (capture && capture.status !== "stale") {
    message = getMessage("popupCaptureFailed");
  }

  elements.manualCaptureStatus.textContent = message;
  elements.manualCaptureStatus.classList.toggle("hidden", !message);
  elements.reportMissedMix.disabled = captureReady;
}

export function renderDiagnosticsPanel(
  state,
  elements,
  {
    getMessage,
    formatNumber,
    isCapturePending = false,
    captureMessageKey = "",
    onIssue
  }
) {
  const events = Array.isArray(state.currentPageBlockedItems)
    ? state.currentPageBlockedItems.map(event => ({
      ...event, pageUrl: state.diagnosticContext?.page?.url || event.pageUrl
    }))
    : [];
  const userIssues = Array.isArray(state.currentPageUserIssues)
    ? state.currentPageUserIssues
    : [];
  const bySurface = state.currentPageBlockedBySurface || {};

  elements.currentPageBlocked.textContent = formatNumber(state.currentPageBlocked);
  elements.pageBlockedPlacements.textContent = formatNumber(
    state.currentPageBlockedPlacements
  );
  elements.pageUniqueLists.classList.toggle(
    "hidden",
    !(state.currentPageBlockedPlacements > state.currentPageBlocked)
  );
  elements.cleanedWatchLink.classList.toggle("hidden", !hasCleanedWatchLink(state));
  elements.currentPageEmpty.classList.toggle("hidden", events.length > 0);
  elements.currentPageItems.classList.toggle("hidden", events.length === 0);
  renderSurfaceBreakdown(bySurface, elements, getMessage, formatNumber);
  renderBlockedEvents(events, userIssues, elements, getMessage, onIssue);
  renderManualCaptureStatus(
    userIssues,
    elements,
    getMessage,
    isCapturePending,
    captureMessageKey
  );
}
