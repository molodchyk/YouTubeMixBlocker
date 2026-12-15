// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { listenForMobileAccess } from "./mobileScripts.js";
import {
  forgetTabDiagnostics
} from "../../features/diagnostics/background/index.js";
import {
  getBlockingSettings
} from "../../features/blocking-settings/background/runtime.js";
import {
  clearBadge,
  initializeStoredState
} from "../../features/stats/background/index.js";
import {
  configureUninstallFeedback
} from "../../features/uninstall-feedback/background/index.js";
import {
  forgetProcessedMessages,
  queueTabMutation,
  registerMessageRouter,
} from "./messageRouter.js";

if (process.env.NODE_ENV !== "development" && !process.env.YMB_OPERA) {
  configureUninstallFeedback().catch(() => {});
}
registerMessageRouter();
listenForMobileAccess(chrome);

chrome.runtime.onInstalled.addListener(() => {
  getBlockingSettings().catch(() => {});
  initializeStoredState().catch(() => {});
});

chrome.tabs.onRemoved.addListener(tabId => {
  queueTabMutation(tabId, async () => {
    forgetProcessedMessages(tabId);
    await forgetTabDiagnostics(tabId);
  }).catch(() => {});
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status !== "loading") return;

  queueTabMutation(tabId, () => clearBadge(tabId)).catch(() => {});
});
