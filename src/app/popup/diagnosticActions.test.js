// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { createDiagnosticActions } from "./diagnosticActions.js";
import { renderDiagnosticsPanel } from "../../features/diagnostics/popup/panel.js";

function createClassList() {
  const values = new Set(["hidden"]);

  return {
    contains(value) {
      return values.has(value);
    },
    remove(value) {
      values.delete(value);
    },
    toggle(value, force) {
      if (force) values.add(value);
      else values.delete(value);
    }
  };
}

function createElements() {
  return {
    cleanedWatchLink: { classList: createClassList() },
    copyPageLog: { disabled: false, textContent: "" },
    currentPageBlocked: { textContent: "" },
    currentPageEmpty: { classList: createClassList() },
    currentPageItems: {
      childElementCount: 0,
      classList: createClassList(),
      replaceChildren() {}
    },
    manualCaptureStatus: {
      classList: createClassList(),
      textContent: ""
    },
    pageBlockedPlacements: { textContent: "" },
    pageLog: {
      toggleAttribute(name, value) {
        this[name] = value;
      }
    },
    pageSurfaceBreakdown: {
      childElementCount: 0,
      classList: createClassList(),
      replaceChildren() {}
    },
    pageUniqueLists: { classList: createClassList() },
    reportMissedMix: { classList: createClassList(), disabled: false }
  };
}

function createContext() {
  return {
    activeTab: { url: "https://www.youtube.com/" },
    activeTabId: 7,
    latestState: {
      diagnosticContext: {
        page: { url: "https://www.youtube.com/" },
        session: { id: "session-7" }
      }
    }
  };
}

function getMessage(key) {
  return key;
}

test("never copies the previous tab session if report refresh fails or navigation wins", async () => {
  const original = globalThis.chrome;
  const context = createContext();
  const replies = [
    { ok: false },
    { ok: true, diagnosticContext: { session: { id: "another-page" } } }
  ];
  const elements = createElements();
  globalThis.chrome = {
    i18n: { getMessage },
    runtime: { sendMessage: async () => replies.shift() }
  };
  try {
    const actions = createDiagnosticActions({
      elements, getContext: () => context, render: () => assert.fail("stale render")
    });
    await assert.rejects(actions.copyPageLog(), /Page report unavailable/);
    await actions.copyPageLog();
    assert.equal(actions.getCaptureMessageKey(), "popupPageChangedRetry");
  } finally {
    globalThis.chrome = original;
  }
});

test("a delayed issue response never replaces the next page", async () => {
  const original = globalThis.chrome;
  const context = createContext();
  let release;
  const reply = new Promise(resolve => { release = resolve; });
  globalThis.chrome = {
    i18n: { getMessage },
    runtime: { sendMessage: () => reply }
  };
  try {
    const actions = createDiagnosticActions({
      elements: createElements(), getContext: () => context, render: () => assert.fail("stale render")
    });
    const operation = actions.markIssue({ type: "incorrectly-blocked", targetEventId: "e1" });
    context.latestState = { diagnosticContext: { session: { id: "page-2" } } };
    release({ ok: true, ...createContext().latestState });
    await operation;
    assert.equal(actions.getCaptureMessageKey(), "popupPageChangedRetry");
  } finally {
    globalThis.chrome = original;
  }
});

test("keeps a failed capture status through normal popup renders", async () => {
  const originalChrome = globalThis.chrome;
  const elements = createElements();

  globalThis.chrome = {
    i18n: { getMessage },
    runtime: {
      async sendMessage() {
        return { ok: false, stale: true };
      }
    }
  };

  try {
    const actions = createDiagnosticActions({
      elements,
      getContext: createContext,
      render() {}
    });

    await actions.captureMissedMix();
    assert.equal(actions.getCaptureMessageKey(), "popupPageChangedRetry");

    renderDiagnosticsPanel({
      currentPageBlocked: 0,
      currentPageBlockedPlacements: 0,
      currentPageUserIssues: []
    }, elements, {
      captureMessageKey: actions.getCaptureMessageKey(),
      formatNumber: String,
      getMessage,
      onIssue() {}
    });

    assert.equal(
      elements.manualCaptureStatus.textContent,
      "popupPageChangedRetry"
    );
    assert.equal(elements.manualCaptureStatus.classList.contains("hidden"), false);
    assert.equal(elements.reportMissedMix.disabled, false);
    assert.equal(elements.reportMissedMix.classList.contains("hidden"), false);
    assert.equal(elements.pageLog["data-capture-ready"], false);
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("clears a local failure when a successful retry is persisted", async () => {
  const originalChrome = globalThis.chrome;
  const elements = createElements();
  const responses = [
    { ok: false, stale: true },
    {
      ok: true,
      diagnosticContext: {
        page: { url: "https://www.youtube.com/" },
        session: { id: "session-7" }
      },
      currentPageUserIssues: [{
        type: "missed-visible-mix",
        capture: { status: "captured", summary: { likelyCandidates: 1 } }
      }]
    }
  ];
  const rendered = [];

  globalThis.chrome = {
    i18n: { getMessage },
    runtime: {
      async sendMessage() {
        return responses.shift();
      }
    }
  };

  try {
    const actions = createDiagnosticActions({
      elements,
      getContext: createContext,
      render(state) {
        rendered.push(state);
        renderDiagnosticsPanel(state, elements, {
          formatNumber: String,
          getMessage,
          onIssue() {}
        });
      }
    });

    await actions.captureMissedMix();
    assert.equal(actions.getCaptureMessageKey(), "popupPageChangedRetry");

    await actions.captureMissedMix();
    assert.equal(actions.getCaptureMessageKey(), "");
    assert.equal(actions.isCapturePending(), false);
    assert.equal(rendered.length, 1);
    assert.equal(elements.pageLog["data-capture-ready"], true);
    assert.equal(elements.reportMissedMix.classList.contains("hidden"), true);
  } finally {
    globalThis.chrome = originalChrome;
  }
});
