// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export const PLAYLIST_LINK_SELECTOR = "a[href*='list='], a[href*='%']";

// YouTube Music also uses the RD namespace for its numbered editorial
// playlists. An explicit radio action on one still starts a Mix.
export const MUSIC_PLAYLIST_PREFIX = "RDCLAK5uy_";
const NO_LIST = Object.freeze({ listId: "", isMix: false });

export function isMixListId(listId, startRadio = false) {
  return Boolean(listId?.startsWith("RD") &&
    (startRadio || !listId.startsWith(MUSIC_PLAYLIST_PREFIX)));
}

function classifyList(url) {
  const listId = url.searchParams.get("list") || "";
  const isMix = isMixListId(listId, url.searchParams.get("start_radio") === "1");
  return { listId, isMix };
}

function isYouTubeWebUrl(url) {
  return ["http:", "https:"].includes(url.protocol) &&
    ["youtube.com", "www.youtube.com"].includes(url.hostname);
}

export function getWatchOrPlaylistLink(value, baseUrl) {
  if (typeof value !== "string" || !value.split("#", 1)[0].includes("?")) return NO_LIST;
  try {
    const url = new URL(value, baseUrl);
    if (
      !isYouTubeWebUrl(url) ||
      !["/watch", "/playlist"].includes(url.pathname)
    ) return NO_LIST;
    return classifyList(url);
  } catch (_error) {
    return NO_LIST;
  }
}

export function getWatchOrPlaylistListId(value, baseUrl) {
  return getWatchOrPlaylistLink(value, baseUrl).listId;
}

export function getMixListId(value, baseUrl) {
  try {
    const { listId, isMix } = classifyList(new URL(value, baseUrl || "https://www.youtube.com/"));
    return isMix ? listId : "";
  } catch (_error) {
    return "";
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

    if (
      !isYouTubeWebUrl(url) ||
      url.pathname !== "/watch" ||
      !url.searchParams.get("v") ||
      !classifyList(url).isMix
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
