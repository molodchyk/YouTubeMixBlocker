// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { parseYouTubePage, MOBILE_ORIGIN } from "../../shared/youtubeSites.js";
import { MOBILE_ACCESS } from "./mobileAccess.js";

function requestedSite(tab) {
  const page = parseYouTubePage(tab?.url);
  if (!Number.isInteger(tab?.id) || page?.protocol !== "https:") return null;
  if (page.origin === MOBILE_ORIGIN) return MOBILE_ACCESS;
  return { origins: [page.origin + "/*"] };
}

export async function checkSiteAccess(tab, mobileSetting = false) {
  const site = mobileSetting ? MOBILE_ACCESS : requestedSite(tab);
  if (!site || !chrome.permissions?.contains) return null;
  try {
    return await chrome.permissions.contains(site);
  } catch {
    // An unsupported permission check must not disable the existing popup.
    return null;
  }
}

export async function pageSessionMatches(tab, sessionId) {
  if (!requestedSite(tab) || !sessionId) return false;
  try {
    const reply = await chrome.tabs.sendMessage(
      tab.id, { type: "get-page-session" }, { frameId: 0 }
    );
    return reply?.sessionId === sessionId;
  } catch {
    return false;
  }
}

// Chrome requires a direct user gesture. Never prompt on install or when
// the popup opens, and never request both sites to fix one missing grant.
export function requestSiteAccess(tab, mobileSetting = false) {
  const site = mobileSetting ? MOBILE_ACCESS : requestedSite(tab);
  return site && chrome.permissions?.request ? chrome.permissions.request(site) : false;
}

export async function readGrantedMobileTab(tab) {
  const current = await chrome.tabs.get(tab.id);
  return parseYouTubePage(current?.url)?.origin === MOBILE_ORIGIN ? current : null;
}

export async function reloadYouTubeTab(tab) {
  if (!requestedSite(tab)) return false;
  const current = await chrome.tabs.get(tab.id);
  if (!current || current.url !== tab.url || current.status === "loading") return false;
  await chrome.tabs.reload(tab.id);
  return true;
}
