// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export {
  addBlockedEvent,
  addScan,
  addUrlCleanEvent,
  addUserIssue,
  clearAllDiagnostics,
  forgetTabDiagnostics,
  getPopupDiagnostics,
  initializeTabDiagnostics
} from "./runtime.js";
export { captureMissedMixIssue } from "./manualCapture.js";
export { getTabCounts } from "./storage.js";
