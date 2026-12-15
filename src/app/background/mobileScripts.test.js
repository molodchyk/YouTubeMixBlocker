// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import test from "node:test";
import assert from "node:assert/strict";
import { listenForMobileAccess } from "./mobileScripts.js";
import { claimDocumentPart, MOBILE_ACCESS } from "../../platform/chrome/mobileAccess.js";

const mobile = "https://m.youtube.com/*";
const granted = { origins: [mobile], permissions: ["scripting"] };

function setup() {
  const events = {}, calls = [], registered = new Map();
  const event = name => ({ addListener(handler) { events[name] = handler; } });
  const state = {
    host: false, scripting: false, failOnce: false,
    tab: { id: 11, url: "https://m.youtube.com/results" },
    probe: { result: true, documentId: "first", frameId: 0 }
  };
  const api = {
    runtime: { onInstalled: event("install"), onStartup: event("startup") },
    permissions: {
      onAdded: event("add"), onRemoved: event("remove"),
      async contains(request) {
        calls.push(["contains", request]);
        return state.scripting && (!request.origins || state.host);
      }
    },
    tabs: { async query(filter) { calls.push(["query", filter]); return [state.tab]; } },
    scripting: {
      async getRegisteredContentScripts({ ids }) {
        return ids.filter(id => registered.has(id)).map(id => registered.get(id));
      },
      async registerContentScripts(items) {
        calls.push(["register", items.map(item => item.id)]);
        if (state.failOnce) {
          state.failOnce = false;
          throw Error("Permission changed");
        }
        for (const item of items) registered.set(item.id, item);
      },
      async unregisterContentScripts({ ids }) {
        calls.push(["unregister", ids]);
        for (const id of ids) registered.delete(id);
      },
      async executeScript(options) {
        if (options.func) {
          calls.push(["probe", options.target, options.args]);
          return [state.probe];
        }
        calls.push(["start", options]);
        return [];
      },
      async insertCSS(options) { calls.push(["style", options]); }
    }
  };
  listenForMobileAccess(api);
  return { calls, registered, state, events };
}

test("install and restart need no new access, scripts, tab inspection or prompts", async () => {
  const { calls, events, registered } = setup();
  assert.deepEqual(MOBILE_ACCESS, granted);
  assert.deepEqual(calls, []);
  await events.install();
  await events.startup();
  await events.add({ origins: ["https://www.youtube.com/*"] });
  await events.remove({ permissions: ["storage"] });
  assert.deepEqual(calls, Array(2).fill(["contains", { permissions: ["scripting"] }]));
  assert.equal(registered.size, 0);
});

test("one permission grant registers both phases and filters only the confirmed document", async () => {
  const { calls, events, registered, state } = setup();
  state.scripting = true;
  await events.add({ permissions: ["scripting"] });
  assert.equal(registered.size, 0);
  state.host = true;
  await events.add({ origins: [mobile] });
  const [images, content] = [...registered.values()];
  assert.equal(images.runAt, "document_start");
  assert.deepEqual(images.css, ["browsing-images.css"]);
  assert.deepEqual(images.js, ["browsing-images.js"]);
  assert.equal(content.runAt, "document_idle");
  assert.deepEqual(content.js, ["content.js"]);
  for (const item of registered.values()) {
    assert.equal(item.persistAcrossSessions, true);
    assert.deepEqual(item.matches, [mobile]);
    assert.ok(!item.allFrames);
  }
  const target = { tabId: 11, documentIds: ["first"] };
  assert.deepEqual(calls.slice(-4), [
    ["query", { active: true, lastFocusedWindow: true, url: [mobile] }],
    ["probe", { tabId: 11 }, ["https://m.youtube.com"]],
    ["style", { target, files: ["browsing-images.css"] }],
    ["start", { target, files: ["browsing-images.js", "content.js"] }]
  ]);
  await Promise.all([events.startup(), events.install()]);
  assert.equal(calls.filter(([kind]) => kind === "register").length, 1);
  assert.equal(calls.filter(([kind]) => kind === "query").length, 1);
});

test("partial registration repairs, revocation and interrupted grants reconcile without duplicates", async () => {
  const { events, registered, state, calls } = setup();
  registered.set("other", { id: "other" });
  state.scripting = state.host = state.failOnce = true;
  await events.add(granted);
  assert.equal(registered.size, 1);
  await events.startup();
  assert.equal(registered.size, 3);
  registered.delete("ymb-mobile-content");
  await Promise.all([events.startup(), events.install()]);
  assert.deepEqual(calls.at(-1), ["contains", granted]);
  assert.equal(registered.size, 3);
  assert.deepEqual(calls.filter(([kind]) => kind === "register").at(-1)[1], ["ymb-mobile-content"]);
  state.host = false;
  await events.remove({ origins: [mobile] });
  assert.deepEqual([...registered.keys()], ["other"]);
  assert.equal(calls.some(([kind]) => kind === "start"), false);
});

test("no immediate attachment after tab closure, navigation, a missing document ID or a second load", async () => {
  for (const change of [
    { tab: undefined }, { tab: { id: 9, url: "https://m.youtube.com.example.org" } },
    { tab: { id: 11, url: "https://www.youtube.com" } },
    { probe: { frameId: 0, documentId: "other", result: false } },
    { probe: { frameId: 1, documentId: "other", result: true } },
    { probe: { frameId: 0, result: true } }
  ]) {
    const { state, events, calls } = setup();
    Object.assign(state, { scripting: true, host: true }, change);
    await events.add(granted);
    assert.equal(calls.some(([kind]) => ["style", "start"].includes(kind)), false);
  }
});

test("duplicate injection never doubles a page session, counter or image watcher", () => {
  const world = { location: { href: "https://m.youtube.com/" } };
  assert.equal(claimDocumentPart("images", world), true);
  assert.equal(claimDocumentPart("content", world), true);
  assert.equal(claimDocumentPart("images", world), false);
  assert.equal(claimDocumentPart("content", world), false);
  assert.equal(claimDocumentPart("content", { location: { href: "https://other.example/" } }), false);
  assert.equal(claimDocumentPart("images", { location: { href: "https://m.youtube.com:8888/" } }), false);
});
