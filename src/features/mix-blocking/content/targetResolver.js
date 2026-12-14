// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { findEndScreenSuggestion } from "./surface.js";
import { getCardLinkKind, getPrimaryCardLink } from "./evidence.js";
import { getMixUrlDetails, getWatchOrPlaylistLink } from "../core/mixUrl.js";

export const PLAYLIST_RENDERER_SELECTOR =
  "ytd-playlist-renderer, ytd-grid-playlist-renderer, ytd-compact-playlist-renderer";
const SEMANTIC_CARD_SELECTOR = "article, [role='listitem']";

function findSemanticMixCard(link) {
  const card = link.closest(SEMANTIC_CARD_SELECTOR);
  if (!card || card.querySelector(SEMANTIC_CARD_SELECTOR)) return null;
  if (!card.matches("[data-is-mix='true'], [list-type='mix' i]")) return null;
  if (getCardLinkKind(link, getPrimaryCardLink(card)) === "secondary") return null;

  const url = window.location.href;
  const { listId, isMix } = getWatchOrPlaylistLink(link.getAttribute("href"), url);
  if (!isMix) return null;
  const actions = card.querySelectorAll("a[href]");
  if (actions.length > 12) return null;
  const videoIds = new Set();
  for (const action of actions) {
    const details = getMixUrlDetails(action.href, url);
    if (!details.videoId && !details.listId) continue;
    const target = getWatchOrPlaylistLink(action.getAttribute("href"), url);
    if (!target.isMix || target.listId !== listId) return null;
    if (details.videoId) videoIds.add(details.videoId);
    if (videoIds.size > 1) return null;
  }
  return card;
}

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
    "ytd-grid-video-renderer, " + PLAYLIST_RENDERER_SELECTOR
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
  const knownRenderer = findRendererContainer(link);
  const renderer = knownRenderer || findSemanticMixCard(link);
  if (!renderer) return null;

  return {
    element: renderer,
    resolution: knownRenderer ? getResolution(renderer) : "semantic-mix-card",
    action: getAction(surface)
  };
}

export function findPotentialCard(element) {
  return findRendererContainer(element) || findHeuristicContainer(element);
}
