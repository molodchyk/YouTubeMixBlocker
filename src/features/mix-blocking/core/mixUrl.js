// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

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

    if (!list?.startsWith("RD")) return value;

    url.searchParams.delete("list");
    url.searchParams.delete("start_radio");

    if (rawValue.startsWith("/") || rawValue.startsWith("?")) {
      return `${url.pathname}${url.search}${url.hash}`;
    }

    return url.toString();
  } catch (_error) {
    return value;
  }
}
