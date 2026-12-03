// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { findEndScreenSuggestion } from "./surface.js";

function findHeuristicContainer(link) {
  let element = link;

  while (element && element !== document.body) {
    const hasImage = element.querySelector?.("img");
    const linkCount = element.querySelectorAll?.("a[href]").length || 0;

    if (hasImage && linkCount > 1) return element;
    element = element.parentElement;
  }

  return null;
}

export function findRendererContainer(element) {
  const endScreenSuggestion = findEndScreenSuggestion(element);
  if (endScreenSuggestion) return endScreenSuggestion;

  const richGridItem = element.closest("ytd-rich-item-renderer");
  if (richGridItem && window.location.pathname !== "/watch") return richGridItem;

  return element.closest(
    "yt-lockup-view-model, " +
    "ytd-radio-renderer, " +
    "ytd-compact-radio-renderer, " +
    "ytd-video-renderer, " +
    "ytd-compact-video-renderer, " +
    "ytd-grid-video-renderer"
  );
}

function getResolution(element) {
  if (findEndScreenSuggestion(element)) return "end-screen-suggestion";
  if (element.tagName.toLowerCase() === "ytd-rich-item-renderer") {
    return "home-rich-grid-renderer";
  }

  return "known-youtube-renderer";
}

function getAction(surface) {
  if (surface === "endScreen") return "hide-end-screen-suggestion";
  return "soft-collapse-renderer";
}

export function resolveRemovalTarget(link, surface) {
  const renderer = findRendererContainer(link);
  if (!renderer) return null;

  return {
    element: renderer,
    resolution: getResolution(renderer),
    action: getAction(surface)
  };
}

export function findPotentialCard(element) {
  return findRendererContainer(element) || findHeuristicContainer(element);
}
