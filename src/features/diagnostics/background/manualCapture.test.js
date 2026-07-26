// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import {
  captureMissedMixIssue,
  isValidCaptureResponse
} from "./manualCapture.js";

const request = {
  requestId: "capture-1",
  expectedPageSessionId: "session-1",
  expectedPageUrl: "https://www.youtube.com/"
};

function createResponse() {
  return {
    schemaVersion: 2,
    requestId: "capture-1",
    pageSessionId: "session-1",
    status: "captured",
    capturedAt: "2026-07-26T08:00:00.000Z",
    page: { url: "https://www.youtube.com/" },
    summary: {},
    candidates: [{ fingerprint: "manual:capture-1:0:card" }]
  };
}

test("validates bounded session-matched manual capture responses", () => {
  assert.equal(isValidCaptureResponse(createResponse(), request), true);
  assert.equal(isValidCaptureResponse({
    ...createResponse(),
    pageSessionId: "session-2"
  }, request), false);
  assert.equal(isValidCaptureResponse({
    ...createResponse(),
    requestId: "capture-2"
  }, request), false);
  assert.equal(isValidCaptureResponse({
    ...createResponse(),
    page: { url: "https://www.youtube.com/watch?v=other" }
  }, request), false);
});

test("rejects oversized or malformed manual capture responses", () => {
  assert.equal(isValidCaptureResponse({
    ...createResponse(),
    padding: "x".repeat(181000)
  }, request), false);
  assert.equal(isValidCaptureResponse({
    ...createResponse(),
    candidates: [{ fingerprint: "" }]
  }, request), false);
  assert.equal(isValidCaptureResponse({
    ...createResponse(),
    candidates: Array.from({ length: 21 }, (_, index) => ({
      fingerprint: `manual:capture-1:${index}:card`
    }))
  }, request), false);
});

function createState(
  sessionId,
  issues = [],
  pageUrl = "https://www.youtube.com/"
) {
  return {
    diagnosticContext: {
      session: { id: sessionId },
      page: { url: pageUrl }
    },
    currentPageUserIssues: [...issues]
  };
}

function createFlowHarness() {
  let activeMutations = 0;
  let sessionId = "session-1";
  const issues = [];
  const calls = [];

  const dependencies = {
    async runMutation(task) {
      assert.equal(activeMutations, 0);
      activeMutations += 1;
      calls.push("mutation:start");
      try {
        return await task();
      } finally {
        calls.push("mutation:end");
        activeMutations -= 1;
      }
    },
    async getDiagnostics() {
      calls.push("diagnostics");
      return createState(sessionId, issues);
    },
    async getTab() {
      assert.equal(activeMutations, 0);
      calls.push("tab");
      return { url: "https://www.youtube.com/" };
    },
    async sendMessage() {
      assert.equal(activeMutations, 0);
      calls.push("send");
      return createResponse();
    },
    async addIssue(_tabId, issue) {
      assert.equal(activeMutations, 1);
      calls.push("persist");
      issues.push(issue);
      return { accepted: true };
    },
    async getState() {
      assert.equal(activeMutations, 0);
      calls.push("state");
      return createState(sessionId, issues);
    }
  };

  return {
    calls,
    dependencies,
    issues,
    get sessionId() {
      return sessionId;
    },
    set sessionId(value) {
      sessionId = value;
    }
  };
}

test("captures outside mutation locks and commits inside a fresh lock", async () => {
  const harness = createFlowHarness();
  const result = await captureMissedMixIssue(7, request, {
    ...harness.dependencies,
    sendTimeoutMs: 50
  });

  assert.equal(result.accepted, true);
  assert.equal(result.captureStatus, "captured");
  assert.equal(harness.issues.length, 1);
  assert.deepEqual(harness.calls, [
    "mutation:start",
    "diagnostics",
    "mutation:end",
    "tab",
    "send",
    "mutation:start",
    "diagnostics",
    "persist",
    "mutation:end",
    "state",
    "tab"
  ]);
});

test("fresh commit rejects a capture superseded by SPA navigation", async () => {
  const harness = createFlowHarness();
  harness.dependencies.sendMessage = async () => {
    harness.sessionId = "session-2";
    return createResponse();
  };

  const result = await captureMissedMixIssue(7, request, harness.dependencies);

  assert.equal(result.accepted, false);
  assert.equal(result.stale, true);
  assert.equal(result.captureStatus, "stale");
  assert.equal(harness.issues.length, 0);
});

test("rejects URL drift before a new SPA session id arrives", async () => {
  const harness = createFlowHarness();
  harness.dependencies.getTab = async () => {
    harness.calls.push("tab");
    return { url: "https://www.youtube.com/watch?v=new-page" };
  };

  const result = await captureMissedMixIssue(
    7,
    request,
    harness.dependencies
  );

  assert.equal(result.accepted, false);
  assert.equal(result.stale, true);
  assert.equal(result.captureStatus, "stale");
  assert.equal(harness.calls.includes("send"), false);
  assert.equal(harness.issues.length, 0);
});

test("rejects URL drift after a capture but before the final response", async () => {
  const harness = createFlowHarness();
  let tabRead = 0;
  harness.dependencies.getTab = async () => {
    harness.calls.push("tab");
    tabRead += 1;
    return {
      url: tabRead === 1
        ? "https://www.youtube.com/"
        : "https://www.youtube.com/watch?v=new-page"
    };
  };

  const result = await captureMissedMixIssue(
    7,
    request,
    harness.dependencies
  );

  assert.equal(result.accepted, false);
  assert.equal(result.stale, true);
  assert.equal(result.captureStatus, "stale");
});

test("fresh commit detects another capture with the same request id", async () => {
  const harness = createFlowHarness();
  harness.dependencies.sendMessage = async () => {
    harness.issues.push({
      type: "missed-visible-mix",
      capture: { requestId: request.requestId }
    });
    return createResponse();
  };

  const result = await captureMissedMixIssue(7, request, harness.dependencies);

  assert.equal(result.accepted, false);
  assert.equal(result.duplicate, true);
  assert.equal(result.captureStatus, "duplicate");
  assert.equal(harness.calls.includes("persist"), false);
});

test("downgrades a committed capture if queue-consistent state lost it", async () => {
  const harness = createFlowHarness();
  harness.dependencies.getState = async () => createState("session-1", []);

  const result = await captureMissedMixIssue(7, request, harness.dependencies);

  assert.equal(result.accepted, false);
  assert.equal(result.stale, true);
  assert.equal(result.captureStatus, "stale");
});

test("bounds a silent content capture and persists the unavailable result", async () => {
  const harness = createFlowHarness();
  harness.dependencies.sendMessage = () => new Promise(() => {});

  const result = await captureMissedMixIssue(7, request, {
    ...harness.dependencies,
    sendTimeoutMs: 5
  });

  assert.equal(result.accepted, true);
  assert.equal(result.captureStatus, "unavailable");
  assert.equal(harness.issues[0].capture.status, "unavailable");
  assert.match(harness.issues[0].capture.error, /timed out/i);
});
