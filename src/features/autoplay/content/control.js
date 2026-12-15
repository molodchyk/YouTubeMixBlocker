// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { watchLocalPreference } from "../../../platform/chrome/localPreference.js";
import { AUTOPLAY_OFF_KEY, isAutoplayOff } from "../preferences.js";
import { MOBILE_ORIGIN } from "../../../shared/youtubeSites.js";

const DESKTOP_SWITCH = "#movie_player button.ytp-autonav-toggle";
const MOBILE_SWITCH =
  "#player-container-id ytm-watch-player-controls player-autonav-toggle > button.ytwAutonavToggleButtonHost";

function standaloneVideoId(url) {
  const { pathname, searchParams } = new URL(url);
  return pathname === "/watch" && !searchParams.has("list")
    ? searchParams.get("v") || ""
    : "";
}

export function connectAutoplayControl() {
  // Mobile YouTube puts its native toggle outside #movie_player. Check the
  // actual pressed state, never the translated label or the icon.
  const mobile = new URL(window.location.href).origin === MOBILE_ORIGIN;
  const selector = mobile ? MOBILE_SWITCH : DESKTOP_SWITCH;
  const stateAttribute = mobile ? "aria-pressed" : "aria-checked";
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
    indicator = mobile || button?.matches("[aria-checked]") ? button
      : button?.querySelector(".ytp-autonav-toggle-button");
    attempted = false;
    if (!button) return;

    observer.observe(button, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [stateAttribute, "aria-disabled", "aria-label", "disabled", "style"]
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

    if (!indicator?.isConnected) watchButton(document.querySelector(selector));
    if (indicator?.getAttribute(stateAttribute) !== "true") {
      attempted = false;
      return;
    }
    if (
      attempted ||
      (mobile && !button.matches(MOBILE_SWITCH)) ||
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
