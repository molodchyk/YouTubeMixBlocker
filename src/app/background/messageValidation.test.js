// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import {
  hasReasonableMessageSize,
  isAllowedBlockingOptionsSender,
  isAllowedContentSender,
  isAllowedExtensionPageSender,
  isValidContentMessage,
  isValidIssue,
  isValidManualCaptureRequest
} from "./messageValidation.js";

globalThis.chrome = { runtime: { id: "extension-id" } };

test("separates YouTube content senders from extension-page senders", () => {
  const contentSender = {
    id: "extension-id",
    frameId: 0,
    url: "https://www.youtube.com/",
    tab: { id: 7 }
  };
  const popupSender = {
    id: "extension-id",
    url: "chrome-extension://extension-id/popup/popup.html"
  };

  assert.equal(isAllowedContentSender(contentSender), true);
  assert.equal(isAllowedExtensionPageSender(contentSender), false);
  assert.equal(isAllowedExtensionPageSender(popupSender), true);
});

test("Vivaldi Android opens our top-level action with a tab, desktop Chrome without one", () => {
  const popup = {
    id: "extension-id",
    url: "chrome-extension://extension-id/popup/popup.html",
    frameId: 0,
    tab: { id: 8 }
  };
  assert.equal(isAllowedExtensionPageSender(popup), true);
  assert.equal(isAllowedExtensionPageSender({ ...popup, tab: undefined }), true);
  for (const change of [
    { frameId: 1 }, { id: "other-extension" },
    { url: "chrome-extension://other-extension/popup/popup.html" },
    { url: "https://m.youtube.com/popup/popup.html" },
    { url: "chrome-extension://extension-id/options/options.html", tab: undefined },
    { url: popup.url + ".extra" }, { url: popup.url + "?other" },
    { url: "chrome-extension://name@extension-id/popup/popup.html" }
  ]) {
    assert.equal(isAllowedExtensionPageSender({ ...popup, ...change }), false);
  }
});

test("allows a top-level options tab to edit blocking settings", () => {
  const options = {
    id: "extension-id",
    url: "chrome-extension://extension-id/options/options.html",
    tab: { id: 8 },
    frameId: 0
  };
  assert.equal(isAllowedBlockingOptionsSender(options), true);
  assert.equal(isAllowedExtensionPageSender(options), false);
  assert.equal(isAllowedBlockingOptionsSender({ ...options, frameId: 1 }), false);
  assert.equal(isAllowedBlockingOptionsSender({ ...options, id: "another-extension" }), false);
  assert.equal(isAllowedBlockingOptionsSender({ ...options, url: "https://www.youtube.com/options/options.html" }), false);
});

test("validates content schemas, issue targets, and payload size", () => {
  assert.equal(isValidContentMessage({
    type: "diagnostic-scan",
    messageId: "message-1",
    pageSessionId: "session-1",
    summary: { scanPasses: 1 },
    candidates: []
  }), true);
  assert.equal(isValidContentMessage({
    type: "diagnostic-scan",
    messageId: "message-2",
    pageSessionId: "session-1",
    summary: {},
    candidates: Array.from({ length: 101 }, () => ({}))
  }), false);
  assert.equal(isValidIssue({
    type: "incorrectly-blocked",
    pageSessionId: "session-1",
    targetEventId: "session-1:2"
  }), true);
  assert.equal(isValidIssue({
    type: "incorrectly-blocked",
    pageSessionId: "session-1"
  }), false);
  assert.equal(isValidIssue({
    type: "missed-visible-mix",
    pageSessionId: ""
  }), false);
  assert.equal(isValidManualCaptureRequest({
    type: "capture-missed-visible-mix",
    tabId: 7,
    requestId: "capture-1",
    expectedPageSessionId: "session-1",
    expectedPageUrl: "https://www.youtube.com/watch?v=abc",
    createdAt: "2026-07-26T08:00:00.000Z"
  }), true);
  assert.equal(isValidManualCaptureRequest({
    type: "capture-missed-visible-mix",
    tabId: 7,
    requestId: "capture-1",
    expectedPageSessionId: "",
    expectedPageUrl: "https://www.youtube.com/"
  }), false);
  assert.equal(isValidManualCaptureRequest({
    type: "capture-missed-visible-mix",
    tabId: 7,
    requestId: "capture-1",
    expectedPageSessionId: "session-1",
    expectedPageUrl: "https://music.youtube.com/",
    createdAt: "2026-07-26T08:00:00.000Z"
  }), false);
  assert.equal(hasReasonableMessageSize({ value: "x".repeat(250000) }), false);
});
