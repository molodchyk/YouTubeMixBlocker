// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export async function getForceInstalledState() {
  const info = await chrome.management.getSelf();
  return info.installType === "admin" && info.mayDisable === false;
}

export function getManagedBlockingPolicy() {
  return chrome.storage.managed.get(["lockBlockingSettings", "blockingRules"]);
}
