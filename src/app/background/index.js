// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  forgetTabDiagnostics
} from "../../features/diagnostics/background/index.js";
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

configureUninstallFeedback().catch(() => {});
registerMessageRouter();

chrome.runtime.onInstalled.addListener(() => {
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
