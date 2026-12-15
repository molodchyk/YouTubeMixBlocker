// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export const DESKTOP_ORIGIN = "https://www.youtube.com";
export const MOBILE_ORIGIN = "https://m.youtube.com";
export const YOUTUBE_HOSTS = [DESKTOP_ORIGIN + "/*", MOBILE_ORIGIN + "/*"];

// WebExtension match patterns also match non-default ports. Check actual
// document origins before accepting a message, reading a page or offering access.
export function isYouTubePage(url) {
  return !url.username && !url.password && !url.port &&
    ((url.protocol === "https:" && (url.origin === DESKTOP_ORIGIN || url.origin === MOBILE_ORIGIN)) ||
      (url.protocol === "http:" && url.hostname === "www.youtube.com"));
}

export function parseYouTubePage(value) {
  try {
    const url = new URL(value);
    return isYouTubePage(url) ? url : null;
  } catch {
    return null;
  }
}

// A link may point to the bare domain without granting access to that site.
export function isYouTubeLink(url) {
  return isYouTubePage(url) ||
    (!url.username && !url.password && !url.port && url.hostname === "youtube.com" &&
      (url.protocol === "https:" || url.protocol === "http:"));
}
