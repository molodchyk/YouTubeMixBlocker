// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import test from "node:test";
import assert from "node:assert/strict";
import { connectSiteAction } from "./siteAction.js";
import { checkSiteAccess, requestSiteAccess, reloadYouTubeTab } from "../../platform/chrome/siteAccess.js";

const tab = { id: 8, status: "complete", url: "https://m.youtube.com/watch?v=abcdefghijk" };
const origin = { origins: ["https://m.youtube.com/*"], permissions: ["scripting"] };

function setup(t, allowed = false, settings) {
  const events = [];
  const original = globalThis.chrome;
  globalThis.chrome = {
    permissions: {
      contains: async site => { events.push(["check", site]); return allowed; },
      request: async site => { events.push(["request", site]); return true; }
    },
    tabs: {
      sendMessage: async () => ({ sessionId: "current" }),
      get: async id => { events.push(["inspect", id]); return tab; },
      reload: async id => { events.push(["reload", id]); }
    }
  };
  t.after(() => {
    if (original) globalThis.chrome = original;
    else delete globalThis.chrome;
  });
  const button = {
    hidden: true, disabled: false,
    addEventListener(type, fn) { assert.equal(type, "click"); this.click = fn; }
  };
  const label = {}, siteName = {};
  const view = connectSiteAction({
    button, label, siteName, settings, getMessage: key => key, changed: () => {},
    close: () => events.push(["close"])
  });
  return { view, events, button, label, siteName };
}

test("a cached session cannot expose old links when the page was reloaded without access", async t => {
  const { view, button, label } = setup(t, true);
  const checks = [];
  chrome.tabs.sendMessage = async (id, message, options) => {
    checks.push({ id, message, options });
    return { sessionId: "current" };
  };
  await view.initialize(tab);
  assert.equal(view.render("old"), false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(view.render("old"), false);
  assert.equal(label.textContent, "popupReloadTab");
  assert.equal(button.hidden, false);
  assert.equal(view.render("current"), false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(view.render("current"), true);
  assert.equal(view.render("current"), true);
  assert.equal(button.hidden, true);
  assert.equal(checks.length, 2);
  assert.deepEqual(checks[0], { id: tab.id, message: { type: "get-page-session" }, options: { frameId: 0 } });
});

test("missing access takes precedence over old counters and reload requires a second click", async t => {
  const { view, events, button, label, siteName } = setup(t);
  await view.initialize(tab);
  assert.equal(view.render(true), false);
  assert.equal(button.hidden, false);
  assert.equal(siteName.textContent, "m.youtube.com");
  assert.equal(label.textContent, "popupAllowSite");
  assert.deepEqual(events, [["check", origin]]);
  const prompt = button.click();
  assert.equal(button.disabled, true);
  await button.click();
  await prompt;
  assert.deepEqual(events, [["check", origin], ["request", origin]]);
  assert.equal(button.disabled, false);
  view.render(null);
  assert.equal(label.textContent, "popupReloadTab");
  await button.click();
  assert.deepEqual(events.slice(2), [["inspect", 8], ["reload", 8], ["close"]]);
});

test("cancelled and failed prompts leave the site unavailable without automatic retries", async t => {
  const { view, button, label, events } = setup(t);
  await view.initialize(tab);
  view.render(false);
  for (const failed of [false, true]) {
    chrome.permissions.request = async () => {
      if (failed) throw new Error("Permission denied");
      return false;
    };
    await button.click();
    assert.equal(view.render(false), false);
    assert.equal(button.disabled, false);
    assert.equal(label.textContent, "popupAllowSite");
  }
  assert.equal(events.every(([kind]) => kind === "check"), true);
});

test("no access prompt on another domain or an active session, no reload after navigation", async t => {
  const { view, button, events } = setup(t, true);
  for (const url of ["https://other.example/", "https://music.youtube.com/", "http://m.youtube.com/", undefined]) {
    const other = { ...tab, url };
    assert.equal(await checkSiteAccess(other), null);
    assert.equal(await requestSiteAccess(other), false);
    assert.equal(await reloadYouTubeTab(other), false);
  }
  assert.deepEqual(events, []);
  await view.initialize(tab);
  assert.equal(view.render("current"), false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(view.render("current"), true);
  assert.equal(button.hidden, true);
  view.render(false);
  assert.equal(button.hidden, false);
  chrome.tabs.get = async () => ({ ...tab, url: "https://m.youtube.com/results" });
  await button.click();
  assert.deepEqual(events, [["check", origin], ["close"]]);
});

test("desktop access is separate and a loading page does not offer a reload", async t => {
  const { view, button, events } = setup(t, true);
  await view.initialize({ ...tab, status: "loading", url: "https://www.youtube.com/" });
  view.render(false);
  assert.equal(button.hidden, true);
  assert.deepEqual(events, [["check", { origins: ["https://www.youtube.com/*"] }]]);
});

test("a concealed tab URL offers the named mobile grant inside settings", async t => {
  const rows = [];
  const { view, button, label, events, siteName } = setup(t, false, { prepend: row => rows.push(row) });
  await view.initialize({ id: 8, status: "complete" });
  assert.equal(view.render("cached"), false);
  assert.equal(rows[0], button);
  assert.equal(siteName.textContent, "m.youtube.com");
  assert.equal(label.textContent, "popupAllowSite");
  assert.deepEqual(events, [["check", origin]]);
  await button.click();
  assert.deepEqual(events.slice(1), [["request", origin], ["inspect", 8]]);
  view.render(null);
  assert.equal(label.textContent, "popupReloadTab");
  await button.click();
  assert.deepEqual(events.slice(-3), [["inspect", 8], ["reload", 8], ["close"]]);
});

test("the open popup can recognize a newly revealed tab without being reopened", async t => {
  const { view, button } = setup(t, false, { prepend() {} });
  const concealed = { id: 8, status: "complete" };
  await view.initialize(concealed);
  assert.equal(view.render(null), false);
  await button.click();
  assert.equal(view.render("current"), false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(view.render("current"), true);
  assert.equal(view.tab?.url, tab.url);
  assert.equal(concealed.url, undefined);
  assert.equal(button.hidden, true);
});

test("granting mobile access cannot offer to reload a different site", async t => {
  const { view, button } = setup(t, false, { prepend() {} });
  chrome.tabs.get = async () => ({ ...tab, url: "https://other.example/" });
  await view.initialize({ id: 8, status: "complete" });
  view.render(null);
  await button.click();
  assert.equal(view.render(null), false);
  assert.equal(view.tab, null);
  assert.equal(button.hidden, true);
});

test("already granted mobile access stays hidden when the tab URL is unknown", async t => {
  const { view, button } = setup(t, true, { prepend() { assert.fail(); } });
  await view.initialize({ id: 8, status: "complete" });
  assert.equal(view.render(null), false);
  assert.equal(button.hidden, true);
});
