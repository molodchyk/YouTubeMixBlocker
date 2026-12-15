// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { getTextSummary, isVisibleBox } from "../../../platform/dom/elementState.js";
import { isMixUrl } from "../core/mixUrl.js";
import { withMixBlockingStyleDisabled } from "./styles.js";

export function isWatchPage() {
  return window.location.pathname === "/watch";
}

export function getCurrentSurface() {
  if (window.location.pathname === "/results") return "search";
  if (isWatchPage()) return "watchSidebar";

  return "recommendations";
}

export function findEndScreenSuggestion(element) {
  return element?.closest(
    "a.ytp-modern-videowall-still, " +
    "a.ytp-videowall-still"
  ) || null;
}

export function isInVideoPreview(element) {
  return Boolean(element.closest("ytd-video-preview, ytd-video-preview-loader"));
}

export function isInPlaybackQueue(element) {
  return Boolean(element.closest?.(
    "ytd-playlist-panel-renderer, .ytp-playlist-menu, ytm-playlist-panel-renderer, " +
    "ytm-playlist-panel-video-renderer, ytm-playlist-video-renderer"
  ));
}

export function getLinkSurface(link) {
  return findEndScreenSuggestion(link)
    ? "endScreen"
    : getCurrentSurface();
}

export function hideEndScreenSuggestion(element) {
  element.hidden = true;
  element.setAttribute("aria-hidden", "true");
  element.removeAttribute("href");
  element.removeAttribute("target");
  element.style.setProperty("display", "none", "important");
  element.style.setProperty("visibility", "hidden", "important");
  element.style.setProperty("pointer-events", "none", "important");
}

export function getEndScreenPositionInfo(link) {
  const suggestion = findEndScreenSuggestion(link);
  const parent = suggestion?.parentElement;
  if (!suggestion || !parent) return null;

  const selector = "a.ytp-modern-videowall-still, a.ytp-videowall-still";
  const grid = parent.closest(
    ".ytp-fullscreen-grid, " +
    ".ytp-endscreen-content, " +
    ".ytp-videowall, " +
    ".ytp-modern-videowall"
  );
  const moviePlayer = document.getElementById("movie_player");
  const directSlots = Array.from(parent.children)
    .filter(child => child.matches?.(selector));
  const slots = directSlots.length > 0
    ? directSlots
    : Array.from(parent.querySelectorAll(selector));
  const mixSlots = slots.filter(slot => isMixUrl(
    slot.getAttribute("href") || slot.href || "",
    window.location.href
  ));
  const slotIndex = slots.indexOf(suggestion);
  const mixSlotIndex = mixSlots.indexOf(suggestion);

  if (slotIndex === -1) return null;

  const visibility = withMixBlockingStyleDisabled(() => {
    const visibleSlots = slots.filter(isVisibleBox);
    const visibleMixSlots = visibleSlots.filter(slot => isMixUrl(
      slot.getAttribute("href") || slot.href || "",
      window.location.href
    ));

    return {
      visibleSlots,
      visibleMixSlots,
      visibleSlotIndex: visibleSlots.indexOf(suggestion),
      visibleMixSlotIndex: visibleMixSlots.indexOf(suggestion),
      slotVisible: isVisibleBox(suggestion),
      containerVisible: isVisibleBox(parent),
      gridVisible: isVisibleBox(grid || parent)
    };
  });

  return {
    slot: slotIndex + 1,
    totalSlots: slots.length,
    visibleSlot: visibility.visibleSlotIndex === -1
      ? 0
      : visibility.visibleSlotIndex + 1,
    totalVisibleSlots: visibility.visibleSlots.length,
    mixSlot: mixSlotIndex === -1 ? 0 : mixSlotIndex + 1,
    totalMixSlots: mixSlots.length,
    visibleMixSlot: visibility.visibleMixSlotIndex === -1
      ? 0
      : visibility.visibleMixSlotIndex + 1,
    totalVisibleMixSlots: visibility.visibleMixSlots.length,
    slotVisible: visibility.slotVisible,
    containerVisible: visibility.containerVisible,
    gridVisible: visibility.gridVisible,
    moviePlayerClasses: getTextSummary(moviePlayer?.className, 300)
  };
}
