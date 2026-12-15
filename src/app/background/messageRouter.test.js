// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";

import { registerMessageRouter } from "./messageRouter.js";

function fixture(withPopupTab = false) {
  const local = {};
  const memory = { "tabBlockedCount:8": 3, tabBlockedCounts: { "9": 6 } };
  const writes = [], badges = [], reads = [], queries = [];
  let receive, connect, subscribe, disconnect;
  const storage = values => ({
    async get(keys) {
      if (values === memory) reads.push(keys);
      return Object.fromEntries((typeof keys === "string" ? [keys] : keys || Object.keys(values))
        .filter(key => key in values).map(key => [key, structuredClone(values[key])]));
    },
    async set(patch) { Object.assign(values, structuredClone(patch)); },
    async remove(keys) { for (const key of [keys].flat()) delete values[key]; }
  });
  const popup = { id: "local", url: "chrome-extension://local/popup/popup.html" };
  if (withPopupTab) Object.assign(popup, { frameId: 0, tab: { id: 21 } });
  const content = { tab: { id: 7 }, url: "https://www.youtube.com/results?search_query=Misty" };
  globalThis.chrome = {
    management: { async getSelf() { return { installType: "normal", mayDisable: true }; } },
    runtime: {
      id: popup.id, getURL: path => "chrome-extension://local" + path,
      onConnect: { addListener: fn => { connect = fn; } },
      onMessage: { addListener: fn => { receive = fn; } }
    },
    tabs: {
      async query(filter) {
        queries.push(filter);
        return [{ id: 7 }, { id: 8 }, { id: 9 }, { id: 10, status: "loading" }, { id: 11 }];
      }
    },
    action: {
      async setBadgeText({ tabId, text }) {
        if (tabId === 11) throw new Error("Tab closed");
        badges.push([tabId, text]);
      },
      async setBadgeBackgroundColor() {}
    },
    storage: { local: storage(local), session: storage(memory) }
  };
  registerMessageRouter();
  connect({
    name: "popup-live", sender: popup, postMessage: value => writes.push(structuredClone(value)),
    onMessage: { addListener: fn => { subscribe = fn; } },
    onDisconnect: { addListener: fn => { disconnect = fn; } }
  });
  subscribe({ type: "subscribe-stats", tabId: 7 });
  const send = (message, sender = popup) => new Promise(resolve => {
    assert.equal(receive({ tabId: 7, ...message }, sender, resolve), true);
  });
  return { send, content, writes, disconnect, badges, reads, queries, local };
}

test("a Vivaldi Android popup loads settings and receives live stats for the YouTube tab", async t => {
  const previous = globalThis.chrome;
  const { send, content, writes, disconnect } = fixture(true);
  t.after(() => { disconnect(); globalThis.chrome = previous; });
  content.url = "https://m.youtube.com/results?search_query=lofi+mix";
  const settings = await send({ type: "get-blocking-settings" });
  assert.equal(settings.ok, true, settings.error);
  assert.equal(settings.blockingSettings.rules.search, true);
  const page = { url: content.url, pathname: "/results" };
  await send({
    type: "page-changed", messageId: "mobile-init",
    diagnostics: { schemaVersion: 2, session: { id: "mobile" }, page }
  }, content);
  const stats = await send({ type: "get-stats", view: "popup" });
  assert.equal(stats.ok, true);
  assert.equal(writes.length, 1);
  assert.equal((await send({ type: "get-stats", view: "popup" }, content)).ok, false);
  assert.equal((await send({ type: "get-blocking-settings" }, content)).ok, false);
});

test("browser route separates live counters from fresh copy and updates every open badge", async t => {
  const previous = globalThis.chrome;
  const { send, content, writes, disconnect, badges, reads, queries, local } = fixture();
  t.after(() => { disconnect(); globalThis.chrome = previous; });
  const session = { id: "page" };
  const page = { url: content.url, pathname: "/results" };
  await send({ type: "page-changed", messageId: "init", diagnostics: { schemaVersion: 2, session, page } }, content);
  const event = {
    eventId: "e1", pageSessionId: session.id, videoId: "v8jq3M_d-rk", listId: "RDv8jq3M_d-rk",
    result: { firstReportForPageKey: true }, card: { title: "Misty", dom: "private-markup" }
  };
  const block = { type: "mix-blocked", messageId: "block", surface: "search", details: event };
  assert.equal((await send(block, content)).accepted, true);
  assert.equal((await send(block, content)).duplicate, true);
  assert.equal(writes.length, 2);
  assert.equal(writes[1].currentPageBlockedItems[0].card.title, "Misty");
  assert.doesNotMatch(JSON.stringify(writes[1]), /private-markup/);
  const scan = {
    type: "diagnostic-scan", messageId: "scan", pageSessionId: session.id,
    summary: { batchId: "batch" }, candidates: [{ fingerprint: "candidate" }]
  };
  assert.equal((await send(scan, content)).accepted, true);
  assert.equal(writes.length, 2);
  const light = await send({ type: "get-stats", view: "popup" });
  assert.equal(light.currentPageDiagnosticEvents, undefined);
  const copy = await send({ type: "get-stats" });
  assert.equal(copy.currentPageDiagnosticEvents[0].card.dom, "private-markup");
  assert.equal(copy.currentPageUnblockedCandidates[0].fingerprint, "candidate");
  assert.equal(copy.stats.totalBlocked, 1);
  assert.equal((await send({ type: "get-stats" }, content)).ok, false);

  badges.length = reads.length = 0;
  const update = settings => send({ type: "update-settings", view: "popup", settings });
  await update({ theme: "dark" });
  assert.deepEqual(queries, []);
  assert.deepEqual(badges, []);
  assert.equal((await update({ showBadge: true })).ok, true);
  assert.deepEqual(queries, [{ url: ["https://www.youtube.com/*", "https://m.youtube.com/*"] }]);
  assert.deepEqual(badges, [[7, "1"], [8, "3"], [9, "6"]]);
  assert.deepEqual(reads, [["tabBlockedCount:8", "tabBlockedCount:9", "tabBlockedCount:11", "tabBlockedCounts"]]);
  badges.length = 0;
  assert.equal((await update({ showBadge: false })).ok, true);
  assert.deepEqual(badges, [[7, ""], [8, ""], [9, ""], [10, ""]]);
  assert.equal(local.settings.theme, "dark");
  assert.equal(local.settings.showBadge, false);
  assert.equal(reads.length, 1);
});
