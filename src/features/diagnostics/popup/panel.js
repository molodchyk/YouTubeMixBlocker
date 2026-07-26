// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  getEventTitle,
  getEventVideoIds,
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
  const parts = [];
  const position = getPositionText(
    event.position || event.card?.position,
    getMessage
  );
  const videoIds = getEventVideoIds(event);

  if (event.listId) parts.push(event.listId);
  if (videoIds.length) parts.push(videoIds.join(", "));
  parts.push(getSurfaceLabel(event.surface, getMessage));
  if (position) parts.push(position);
  if (event.decision?.targetResolution) {
    parts.push(event.decision.targetResolution);
  }

  return parts.filter(Boolean).join(" · ");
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

function createIssueButton(event, marked, getMessage, onIssue) {
  const button = document.createElement("button");
  button.className = "page-item-report secondary-button";
  button.type = "button";
  button.disabled = marked;
  button.textContent = marked
    ? getMessage("popupIssueMarked")
    : getMessage("popupMarkIncorrect");

  button.addEventListener("click", () => {
    onIssue({
      type: "incorrectly-blocked",
      targetEventId: event.eventId,
      createdAt: new Date().toISOString()
    });
  });
  return button;
}

function renderBlockedEvents(events, userIssues, elements, getMessage, onIssue) {
  elements.currentPageItems.replaceChildren();

  events.forEach(event => {
    const listItem = document.createElement("li");
    const title = document.createElement("span");
    const meta = document.createElement("span");

    title.className = "page-item-title";
    title.textContent = getEventTitle(event);
    listItem.append(title);

    const metaText = getEventMeta(event, getMessage);
    if (metaText) {
      meta.className = "page-item-meta";
      meta.textContent = metaText;
      listItem.append(meta);
    }

    listItem.append(createIssueButton(
      event,
      isEventMarked(userIssues, event.eventId),
      getMessage,
      onIssue
    ));
    elements.currentPageItems.append(listItem);
  });
}

function renderManualCaptureStatus(
  userIssues,
  elements,
  getMessage,
  isCapturePending,
  captureMessageKey
) {
  if (isCapturePending) {
    elements.manualCaptureStatus.textContent = getMessage(
      "popupCapturingEvidence"
    );
    elements.manualCaptureStatus.classList.remove("hidden");
    elements.reportMissedMix.disabled = true;
    elements.reportMissedMix.textContent = getMessage(
      "popupCapturingEvidence"
    );
    return;
  }

  if (captureMessageKey) {
    elements.manualCaptureStatus.textContent = getMessage(captureMessageKey);
    elements.manualCaptureStatus.classList.remove("hidden");
    elements.reportMissedMix.disabled = false;
    elements.reportMissedMix.textContent = getMessage("popupMarkMissed");
    return;
  }

  const issue = userIssues.find(item => item.type === "missed-visible-mix");
  const capture = issue?.capture;
  let message = "";

  if (capture?.status === "captured") {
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
  elements.reportMissedMix.disabled = capture?.status === "captured";
  elements.reportMissedMix.textContent = capture?.status === "captured"
    ? getMessage("popupIssueCaptured")
    : getMessage("popupMarkMissed");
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
    ? state.currentPageBlockedItems
    : [];
  const userIssues = Array.isArray(state.currentPageUserIssues)
    ? state.currentPageUserIssues
    : [];
  const bySurface = state.currentPageBlockedBySurface || {};

  elements.currentPageBlocked.textContent = formatNumber(state.currentPageBlocked);
  elements.pageBlockedPlacements.textContent = formatNumber(
    state.currentPageBlockedPlacements
  );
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
