// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  isAllowedExtensionPageSender,
  isPlainObject
} from "./messageValidation.js";

const portsByTab = new Map();

function removePort(port) {
  for (const [tabId, ports] of portsByTab) {
    ports.delete(port);
    if (ports.size === 0) portsByTab.delete(tabId);
  }
}

export function registerLiveUpdates() {
  chrome.runtime.onConnect.addListener(port => {
    if (
      port.name !== "popup-live" ||
      !isAllowedExtensionPageSender(port.sender)
    ) {
      port.disconnect();
      return;
    }

    port.onMessage.addListener(message => {
      if (
        !isPlainObject(message) ||
        message.type !== "subscribe-stats" ||
        !Number.isInteger(message.tabId)
      ) {
        return;
      }

      removePort(port);
      const ports = portsByTab.get(message.tabId) || new Set();
      ports.add(port);
      portsByTab.set(message.tabId, ports);
    });
    port.onDisconnect.addListener(() => removePort(port));
  });
}

export async function broadcastLiveState(tabId, getState) {
  const ports = portsByTab.get(tabId);
  if (!ports?.size) return;

  const message = {
    type: "stats-changed",
    tabId,
    ...(await getState(tabId, false))
  };

  for (const port of [...ports]) {
    try {
      port.postMessage(message);
    } catch (_error) {
      removePort(port);
    }
  }
}
