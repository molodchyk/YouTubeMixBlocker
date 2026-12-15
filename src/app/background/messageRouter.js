// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { createKeyedQueue } from "../../shared/async/keyedQueue.js";
import {
  getBlockingSettings,
  setBlockingPreset,
  setBlockingPaused,
  updateBlockingSettings
} from "../../features/blocking-settings/background/runtime.js";
import {
  addBlockedEvent,
  addScan,
  addUrlCleanEvent,
  addUserIssue,
  captureMissedMixIssue,
  clearAllDiagnostics,
  getPopupDiagnostics,
  initializeTabDiagnostics
} from "../../features/diagnostics/background/index.js";
import {
  clearBadge,
  getStoredState,
  recordBlockedStat,
  recordUrlCleanedStat,
  resetStats,
  updateBadge,
  updateSettings
} from "../../features/stats/background/index.js";
import {
  broadcastLiveState,
  registerLiveUpdates
} from "./liveUpdates.js";
import { refreshBadges } from "./refreshBadges.js";
import {
  hasReasonableMessageSize,
  isAllowedBlockingOptionsSender,
  isAllowedContentSender,
  isAllowedExtensionPageSender,
  isPlainObject,
  isValidContentMessage,
  isValidIssue,
  isValidManualCaptureRequest,
  normalizeSettingsPatch
} from "./messageValidation.js";

const tabQueue = createKeyedQueue();
const mutationQueue = createKeyedQueue();
const processedMessageIds = new Map();

function rememberMessage(tabId, messageId) {
  const ids = processedMessageIds.get(tabId) || [];
  ids.push(messageId);
  processedMessageIds.set(tabId, ids.slice(-200));
}

function wasProcessed(tabId, messageId) {
  return processedMessageIds.get(tabId)?.includes(messageId) || false;
}

export function forgetProcessedMessages(tabId) {
  processedMessageIds.delete(tabId);
}

export function queueTabMutation(tabId, task) {
  return mutationQueue.run("all", () => tabQueue.run(tabId, task));
}

async function queueContentMessage(tabId, message, task) {
  return queueTabMutation(tabId, async () => {
    if (wasProcessed(tabId, message.messageId)) {
      return { ok: true, duplicate: true };
    }

    const response = await task();
    rememberMessage(tabId, message.messageId);
    return response;
  });
}

async function getPopupState(tabId, waitForQueue = true, view) {
  if (waitForQueue) {
    await mutationQueue.wait("all");
    if (tabId) await tabQueue.wait(tabId);
  }

  const [state, diagnostics] = await Promise.all([
    getStoredState(),
    getPopupDiagnostics(tabId, view)
  ]);
  return { ...state, ...diagnostics };
}

function broadcast(tabId) {
  return broadcastLiveState(tabId, id => getPopupState(id, false, "popup"));
}

function handleBlockingSettingsMessage(message, sender) {
  if (message.type === "get-blocking-rules" && isAllowedContentSender(sender)) {
    return getBlockingSettings().then(({ rules, pausedUntil }) => ({ ok: true, rules, pausedUntil }));
  }

  if (message.type === "get-blocking-settings" && (
    isAllowedBlockingOptionsSender(sender) || isAllowedExtensionPageSender(sender)
  )) {
    return getBlockingSettings().then(blockingSettings => ({ ok: true, blockingSettings }));
  }

  if (
    message.type === "set-blocking-preset" &&
    (isAllowedExtensionPageSender(sender) || isAllowedBlockingOptionsSender(sender)) &&
    ["strict", "links", "custom"].includes(message.preset)
  ) {
    return setBlockingPreset(message.preset);
  }

  if (
    message.type === "set-blocking-paused" &&
    isAllowedExtensionPageSender(sender) &&
    typeof message.paused === "boolean" &&
    (message.untilResumed === undefined || typeof message.untilResumed === "boolean")
  ) {
    return setBlockingPaused(message.paused, message.untilResumed);
  }

  if (
    message.type === "update-blocking-settings" &&
    isAllowedBlockingOptionsSender(sender) &&
    isPlainObject(message.patch)
  ) {
    return updateBlockingSettings(message.patch);
  }

  return null;
}

function handleContentMessage(message, sender) {
  if (!isAllowedContentSender(sender) || !isValidContentMessage(message)) {
    return null;
  }

  const tabId = sender.tab.id;

  if (message.type === "page-changed") {
    return queueContentMessage(tabId, message, async () => {
      const result = await initializeTabDiagnostics(tabId, message.diagnostics);
      await clearBadge(tabId);
      await broadcast(tabId);
      return { ok: true, accepted: result.accepted };
    });
  }

  if (message.type === "mix-blocked") {
    return queueContentMessage(tabId, message, async () => {
      const result = await addBlockedEvent(
        tabId,
        message.surface,
        message.details,
        message.deliveryHealth
      );

      if (result.accepted && message.details.result?.firstReportForPageKey) {
        await recordBlockedStat(message.surface);
      }
      if (result.accepted) {
        await updateBadge(tabId, result.details.count);
        await broadcast(tabId);
      }
      return { ok: true, accepted: result.accepted, stale: result.stale };
    });
  }

  if (message.type === "diagnostic-scan") {
    return queueContentMessage(tabId, message, async () => {
      const result = await addScan(
        tabId,
        message.pageSessionId,
        message.summary,
        message.candidates,
        message.deliveryHealth
      );
      // Scan health and candidates are only read by a fresh report export.
      // Re-sending them here rebuilt the popup on every unrelated DOM change.
      return { ok: true, accepted: result.accepted, stale: result.stale };
    });
  }

  if (message.type === "mix-url-cleaned") {
    return queueContentMessage(tabId, message, async () => {
      const result = await addUrlCleanEvent(
        tabId,
        message.details,
        message.deliveryHealth
      );

      if (result.accepted) {
        await recordUrlCleanedStat();
        await broadcast(tabId);
      }
      return { ok: true, accepted: result.accepted, stale: result.stale };
    });
  }

  return null;
}

async function handleExtensionMessage(message, sender) {
  if (!isAllowedExtensionPageSender(sender)) return null;

  const tabId = Number.isInteger(message.tabId) ? message.tabId : null;
  const replyState = () => getPopupState(tabId, true, message.view);

  if (message.type === "get-stats") {
    return { ok: true, ...(await replyState()) };
  }

  if (message.type === "update-settings" && isPlainObject(message.settings)) {
    await mutationQueue.run("all", async () => {
      const patch = normalizeSettingsPatch(message.settings);
      const settings = await updateSettings(patch);
      if ("showBadge" in patch) await refreshBadges(settings, tabId);
      if (tabId) await broadcast(tabId);
    });
    return { ok: true, ...(await replyState()) };
  }

  if (
    message.type === "mark-diagnostic-issue" &&
    tabId &&
    message.issue?.type === "incorrectly-blocked" &&
    isValidIssue(message.issue)
  ) {
    const result = await queueTabMutation(tabId, async () => {
      const result = await addUserIssue(tabId, message.issue);
      if (result.accepted) await broadcast(tabId);
      return result;
    });
    return { ok: result.accepted, stale: result.stale, ...(await replyState()) };
  }

  if (isValidManualCaptureRequest(message)) {
    const result = await captureMissedMixIssue(tabId, message, {
      runMutation: task => queueTabMutation(tabId, task),
      getState: () => getPopupState(tabId)
    });
    const state = result.state || {};
    return {
      ok: Boolean(result.accepted || result.duplicate),
      captureStatus: result.captureStatus,
      stale: Boolean(result.stale),
      ...state
    };
  }

  if (message.type === "reset-stats") {
    const tabIds = await mutationQueue.run("all", async () => {
      const affected = await clearAllDiagnostics();
      if (tabId && !affected.includes(tabId)) affected.push(tabId);
      await resetStats();
      await Promise.all(affected.map(clearBadge));
      return affected;
    });
    await Promise.allSettled(tabIds.map(tabId => (
      chrome.tabs.sendMessage(tabId, { type: "reset-page-diagnostics" })
    )));
    await Promise.all(tabIds.map(broadcast));
    return { ok: true, ...(await replyState()) };
  }

  return null;
}

export function registerMessageRouter() {
  registerLiveUpdates();

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (
      !isPlainObject(message) ||
      typeof message.type !== "string" ||
      !hasReasonableMessageSize(message)
    ) {
      return false;
    }

    const operation = handleBlockingSettingsMessage(message, sender) ||
      handleContentMessage(message, sender) ||
      handleExtensionMessage(message, sender);

    Promise.resolve(operation)
      .then(response => sendResponse(response || { ok: false }))
      .catch(error => sendResponse({
        ok: false,
        error: String(error?.message || error).slice(0, 300)
      }));
    return true;
  });
}

export {
  broadcast,
  getPopupState,
  mutationQueue,
  processedMessageIds,
  tabQueue
};
