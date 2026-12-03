// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import "./background.js";

const alarmName = "development-build-check";
const loadedVersion = chrome.runtime.getManifest().version_name;

async function checkForBuild() {
  const response = await fetch(chrome.runtime.getURL("dev-build.txt"), {
    cache: "no-store"
  });
  if (!response.ok) return;

  const version = (await response.text()).trim();
  if (version.endsWith("-dev") && version !== loadedVersion) {
    chrome.runtime.reload();
  }
}

async function refreshActiveYouTubeTab() {
  const [tab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true,
    url: "https://www.youtube.com/*"
  });
  if (Number.isInteger(tab?.id)) await chrome.tabs.reload(tab.id);
}

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === alarmName) checkForBuild().catch(() => {});
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "update") refreshActiveYouTubeTab().catch(() => {});
});

async function ensureAlarm() {
  if (!await chrome.alarms.get(alarmName)) {
    await chrome.alarms.create(alarmName, { periodInMinutes: 0.05 });
  }
}

ensureAlarm().catch(() => {});
