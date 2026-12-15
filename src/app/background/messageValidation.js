// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { canonicalizeDiagnosticPageUrl } from "../../features/diagnostics/index.js";

const surfaces = new Set([
  "recommendations",
  "search",
  "watchSidebar",
  "endScreen"
]);
const issueTypes = new Set(["incorrectly-blocked", "missed-visible-mix"]);
const MAX_MESSAGE_BYTES = 240000;

export function isPlainObject(value) {
  return Boolean(value) &&
    typeof value === "object" &&
    !Array.isArray(value);
}

export function hasReasonableMessageSize(message) {
  try {
    return new TextEncoder().encode(JSON.stringify(message)).byteLength <=
      MAX_MESSAGE_BYTES;
  } catch (_error) {
    return false;
  }
}

export function isAllowedContentSender(sender) {
  if (
    !Number.isInteger(sender.tab?.id) ||
    (sender.frameId ?? 0) !== 0 ||
    typeof sender.url !== "string"
  ) {
    return false;
  }

  return Boolean(canonicalizeDiagnosticPageUrl(sender.url));
}

function getOwnExtensionDocument(sender) {
  if (sender.id !== chrome.runtime.id) return null;

  try {
    const url = new URL(sender.documentUrl || sender.url || "");
    return url.protocol === "chrome-extension:" &&
      url.hostname === chrome.runtime.id ? url : null;
  } catch (_error) {
    return null;
  }
}

export function isAllowedExtensionPageSender(sender) {
  // Vivaldi for Android gives the toolbar popup its own tab. Identify the
  // extension's top-level action document directly on both platforms.
  return (sender.frameId ?? 0) === 0 &&
    getOwnExtensionDocument(sender)?.href === `chrome-extension://${chrome.runtime.id}/popup/popup.html`;
}

export function isAllowedBlockingOptionsSender(sender) {
  return (sender.frameId ?? 0) === 0 &&
    getOwnExtensionDocument(sender)?.pathname === "/options/options.html";
}

function hasMessageIdentity(message) {
  return typeof message.messageId === "string" &&
    message.messageId.length > 0 &&
    message.messageId.length <= 120;
}

export function isValidContentMessage(message) {
  if (!isPlainObject(message) || !hasMessageIdentity(message)) return false;

  if (message.type === "page-changed") {
    return isPlainObject(message.diagnostics) &&
      message.diagnostics.schemaVersion === 2 &&
      typeof message.diagnostics.session?.id === "string" &&
      message.diagnostics.session.id.length <= 120;
  }

  if (message.type === "mix-blocked") {
    return surfaces.has(message.surface) &&
      isPlainObject(message.details) &&
      typeof message.details.eventId === "string" &&
      typeof message.details.pageSessionId === "string";
  }

  if (message.type === "diagnostic-scan") {
    return typeof message.pageSessionId === "string" &&
      message.pageSessionId.length <= 120 &&
      isPlainObject(message.summary) &&
      Array.isArray(message.candidates) &&
      message.candidates.length <= 100;
  }

  if (message.type === "mix-url-cleaned") {
    return isPlainObject(message.details) &&
      typeof message.details.eventId === "string" &&
      typeof message.details.pageSessionId === "string";
  }

  return false;
}

export function normalizeSettingsPatch(settings) {
  const patch = {};

  if (typeof settings?.showBadge === "boolean") {
    patch.showBadge = settings.showBadge;
  }
  if (typeof settings?.showDetailedCounters === "boolean") {
    patch.showDetailedCounters = settings.showDetailedCounters;
  }
  if (["system", "light", "dark"].includes(settings?.theme)) {
    patch.theme = settings.theme;
  }

  return patch;
}

export function isValidIssue(issue) {
  if (!isPlainObject(issue) || !issueTypes.has(issue.type)) return false;
  if (
    typeof issue.pageSessionId !== "string" ||
    issue.pageSessionId.length === 0 ||
    issue.pageSessionId.length > 120
  ) {
    return false;
  }
  if (issue.type === "incorrectly-blocked") {
    return typeof issue.targetEventId === "string" &&
      issue.targetEventId.length > 0 &&
      issue.targetEventId.length <= 240;
  }
  return true;
}

export function isValidManualCaptureRequest(message) {
  return isPlainObject(message) &&
    message.type === "capture-missed-visible-mix" &&
    Number.isInteger(message.tabId) &&
    typeof message.requestId === "string" &&
    message.requestId.length > 0 &&
    message.requestId.length <= 120 &&
    typeof message.expectedPageSessionId === "string" &&
    message.expectedPageSessionId.length > 0 &&
    message.expectedPageSessionId.length <= 120 &&
    typeof message.expectedPageUrl === "string" &&
    message.expectedPageUrl.length > 0 &&
    message.expectedPageUrl.length <= 1000 &&
    Boolean(canonicalizeDiagnosticPageUrl(message.expectedPageUrl)) &&
    typeof message.createdAt === "string" &&
    message.createdAt.length > 0 &&
    message.createdAt.length <= 40 &&
    Number.isFinite(Date.parse(message.createdAt));
}
