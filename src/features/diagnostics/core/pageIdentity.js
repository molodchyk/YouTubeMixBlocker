// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

const YOUTUBE_HOSTNAME = "www.youtube.com";

export function canonicalizeDiagnosticPageUrl(value) {
  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.hostname !== YOUTUBE_HOSTNAME
    ) {
      return "";
    }

    return url.href;
  } catch (_error) {
    return "";
  }
}
