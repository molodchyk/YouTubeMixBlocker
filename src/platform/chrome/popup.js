// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export async function getActiveTab() {
  const tabs = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  return tabs[0] || null;
}

export function sendPopupMessage(message) {
  return chrome.runtime.sendMessage(message);
}

export function getManifest() {
  return chrome.runtime.getManifest();
}

export function getMessage(key, fallback = "", substitutions) {
  return chrome.i18n.getMessage(key, substitutions) || fallback || key;
}

export function getUiLanguage() {
  // Chrome can load a preferred extension locale even when its own UI falls back.
  return getMessage("appLocale", chrome.i18n.getUILanguage?.() || "en");
}

export function isSupportedYouTubeTab(tab) {
  try {
    const url = new URL(tab?.url || "");
    return ["http:", "https:"].includes(url.protocol) &&
      url.hostname === "www.youtube.com";
  } catch (_error) {
    return false;
  }
}

export function connectLiveStats(tabId, onMessage) {
  if (!Number.isInteger(tabId)) return null;

  const port = chrome.runtime.connect({ name: "popup-live" });
  port.onMessage.addListener(message => {
    if (message?.type === "stats-changed" && message.tabId === tabId) {
      onMessage(message);
    }
  });
  port.postMessage({ type: "subscribe-stats", tabId });
  return port;
}
