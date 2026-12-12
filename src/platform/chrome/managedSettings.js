// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export async function getForceInstalledState() {
  if (process.env.YMB_OPERA) return false;
  const info = await chrome.management.getSelf();
  return info.installType === "admin" && info.mayDisable === false;
}

export async function getManagedBlockingPolicy() {
  if (process.env.YMB_OPERA) return {};
  return chrome.storage.managed.get(["lockBlockingSettings", "blockingRules"]);
}
