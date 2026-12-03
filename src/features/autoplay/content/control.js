// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { watchLocalPreference } from "../../../platform/chrome/localPreference.js";
import { AUTOPLAY_OFF_KEY, isAutoplayOff } from "../preferences.js";

const AUTOPLAY_BUTTON = "#movie_player button.ytp-autonav-toggle";

function standaloneVideoId(url) {
  const { pathname, searchParams } = new URL(url);
  return pathname === "/watch" && !searchParams.get("list")
    ? searchParams.get("v") || ""
    : "";
}

export function connectAutoplayControl() {
  let enabled = false;
  let lastUrl;
  let videoId = "";
  let button;
  let indicator;
  let attempted = false;
  const observer = new MutationObserver(apply);

  function watchButton(nextButton) {
    observer.disconnect();
    button = nextButton;
    indicator = button?.matches("[aria-checked]") ? button
      : button?.querySelector(".ytp-autonav-toggle-button");
    attempted = false;
    if (!button) return;

    observer.observe(button, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-checked", "aria-disabled", "aria-label", "disabled", "style"]
    });
  }

  function apply() {
    if (!enabled) return;
    const url = window.location.href;
    if (url !== lastUrl) {
      lastUrl = url;
      const currentVideo = standaloneVideoId(url);
      if (currentVideo !== videoId) {
        videoId = currentVideo;
        watchButton(null);
      }
    }
    if (!videoId) return;

    if (!indicator?.isConnected) watchButton(document.querySelector(AUTOPLAY_BUTTON));
    if (indicator?.getAttribute("aria-checked") !== "true") {
      attempted = false;
      return;
    }
    if (
      attempted ||
      !button.hasAttribute("aria-label") ||
      button.matches(":disabled, [aria-disabled='true']") ||
      !button.getClientRects().length
    ) return;

    attempted = true;
    button.click();
  }

  watchLocalPreference(AUTOPLAY_OFF_KEY, value => {
    enabled = isAutoplayOff(value);
    if (enabled) apply();
    else watchButton(null);
  });
  return apply;
}
