// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export const PLAYLIST_LINK_SELECTOR = "a[href*='list='], a[href*='%']";

function isYouTubeWebUrl(url) {
  return ["http:", "https:"].includes(url.protocol) &&
    ["youtube.com", "www.youtube.com"].includes(url.hostname);
}

export function getWatchOrPlaylistListId(value, baseUrl) {
  if (typeof value !== "string" || !value.split("#", 1)[0].includes("?")) return "";
  try {
    const url = new URL(value, baseUrl);
    if (
      !isYouTubeWebUrl(url) ||
      !["/watch", "/playlist"].includes(url.pathname)
    ) return "";
    return url.searchParams.get("list") || "";
  } catch (_error) {
    return "";
  }
}

export function getMixListId(value, baseUrl) {
  try {
    const url = new URL(value, baseUrl);
    const listId = url.searchParams.get("list") || "";

    return listId.startsWith("RD") ? listId : "";
  } catch (_error) {
    return /[?&]list=RD/.test(String(value)) ? "RD" : "";
  }
}

export function isMixUrl(value, baseUrl) {
  return Boolean(getMixListId(value, baseUrl));
}

export function getMixKey(value, baseUrl) {
  try {
    const url = new URL(value, baseUrl);
    const videoId = url.searchParams.get("v") || "";
    const listId = url.searchParams.get("list") || "";

    return `${videoId}|${listId}`;
  } catch (_error) {
    return String(value);
  }
}

export function getMixUrlDetails(value, baseUrl) {
  try {
    const url = new URL(value, baseUrl);

    return {
      videoId: url.searchParams.get("v") || "",
      listId: url.searchParams.get("list") || "",
      startRadio: url.searchParams.get("start_radio") === "1"
    };
  } catch (_error) {
    return {
      videoId: "",
      listId: getMixListId(value, baseUrl),
      startRadio: /[?&]start_radio=1(?:&|$)/.test(String(value))
    };
  }
}

export function getCleanMixUrl(value, baseUrl) {
  if (!value) return value;

  try {
    const rawValue = String(value);
    const url = new URL(rawValue, baseUrl);
    const list = url.searchParams.get("list");

    if (
      !isYouTubeWebUrl(url) ||
      url.pathname !== "/watch" ||
      !url.searchParams.get("v") ||
      !list?.startsWith("RD")
    ) return value;

    url.searchParams.delete("list");
    url.searchParams.delete("start_radio");
    url.searchParams.delete("index");

    if (rawValue.startsWith("/") || rawValue.startsWith("?")) {
      return `${url.pathname}${url.search}${url.hash}`;
    }

    return url.toString();
  } catch (_error) {
    return value;
  }
}
