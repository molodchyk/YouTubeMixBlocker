// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

// Match a card, never its section, shelf, feed or watch-page container.
export const RADIO_RENDERERS = [
  "ytd-radio-renderer", "ytd-compact-radio-renderer",
  "ytm-radio-renderer", "ytm-compact-radio-renderer"
].join(", ");

export const MOBILE_VIDEO_RENDERERS = [
  "ytm-video-with-context-renderer", "ytm-compact-video-renderer", "ytm-video-renderer"
].join(", ");

export const PLAYLIST_RENDERER_SELECTOR = [
  "ytd-playlist-renderer", "ytd-grid-playlist-renderer", "ytd-compact-playlist-renderer",
  "ytm-playlist-renderer", "ytm-compact-playlist-renderer"
].join(", ");

export const CARD_RENDERERS = [
  "yt-lockup-view-model", "ytm-lockup-view-model",
  RADIO_RENDERERS, MOBILE_VIDEO_RENDERERS, PLAYLIST_RENDERER_SELECTOR,
  "ytd-video-renderer", "ytd-compact-video-renderer", "ytd-grid-video-renderer"
].join(", ");

export const MOBILE_RADIO_OVERLAY = ".radioBottomOverlayHost";
