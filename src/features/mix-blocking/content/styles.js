// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

const STYLE_ID = "youtube-mix-blocker-player-styles";

export function setEndScreenBlockingStyleEnabled(enabled) {
  const installed = document.getElementById(STYLE_ID);
  if (installed) {
    installed.disabled = !enabled;
    return;
  }
  if (!enabled) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    #movie_player a.ytp-modern-videowall-still[href*="?list=RD"],
    #movie_player a.ytp-modern-videowall-still[href*="&list=RD"],
    #movie_player a.ytp-modern-videowall-still[data-mix-blocked="true"],
    #movie_player a.ytp-videowall-still[href*="?list=RD"],
    #movie_player a.ytp-videowall-still[href*="&list=RD"],
    #movie_player a.ytp-videowall-still[data-mix-blocked="true"] {
      display: none !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
  `;

  document.documentElement.append(style);
}

export function withMixBlockingStyleDisabled(callback) {
  const style = document.getElementById(STYLE_ID);
  const wasDisabled = style?.disabled;

  if (style) style.disabled = true;

  try {
    return callback();
  } finally {
    if (style) style.disabled = wasDisabled;
  }
}
