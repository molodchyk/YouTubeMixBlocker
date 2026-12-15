// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import test from "node:test";
import assert from "node:assert/strict";
import { connectAutoplayControl } from "./control.js";

const mobile = "https://m.youtube.com/watch?v=UOLEEkYO4MA";
const selector = "#player-container-id ytm-watch-player-controls player-autonav-toggle > button.ytwAutonavToggleButtonHost";

async function setup(t, href = mobile) {
  const prior = new Map(["chrome", "window", "document", "MutationObserver"].map(k => [k, globalThis[k]]));
  t.after(() => {
    for (const [k, value] of prior) {
      if (value === undefined) delete globalThis[k];
      else globalThis[k] = value;
    }
  });
  const state = {
    visible: true, disabled: false, pressed: "true", checked: "true", labelled: true,
    inside: true, clicks: 0, filter: [], selected: []
  };
  let change;
  globalThis.chrome = { storage: {
    onChanged: { addListener(listener) { change = listener; } },
    local: { get: async () => ({ keepAutoplayOff: false }) }
  } };
  globalThis.window = { location: { href } };
  globalThis.MutationObserver = class {
    constructor(apply) { state.mutate = apply; }
    disconnect() { state.filter = []; }
    observe(el, opts) { state.filter = opts.attributeFilter; }
  };
  const button = {
    isConnected: true,
    getAttribute(name) {
      if (name === "aria-pressed") return state.pressed;
      if (name === "aria-checked") return state.checked;
      return null;
    },
    hasAttribute(name) { return name === "aria-label" && state.labelled; },
    matches(pattern) {
      if (pattern === selector) return state.inside;
      if (pattern === "[aria-checked]") return href.includes("www.");
      if (pattern.includes("disabled")) return state.disabled;
      return false;
    },
    querySelector() { return null; },
    click() { state.clicks++; },
    getClientRects() { return state.visible ? [{}] : []; }
  };
  globalThis.document = { querySelector(query) {
    state.selected.push(query);
    const expected = href.includes("www.") ? "#movie_player button.ytp-autonav-toggle" : selector;
    return query === expected && state.inside ? button : null;
  } };
  state.set = newValue => change({ keepAutoplayOff: { newValue } }, "local");
  state.sync = connectAutoplayControl();
  await Promise.resolve();
  return state;
}

test("Android player uses aria-pressed and turns off only an explicitly enabled Autoplay switch", async t => {
  const s = await setup(t);
  s.sync();
  assert.deepEqual(s.selected, []);
  s.set(true);
  assert.equal(s.clicks, 1);
  assert.ok(s.filter.includes("aria-pressed"));
  s.mutate();
  s.sync();
  assert.equal(s.clicks, 1, "do not click twice while waiting for YouTube");
  s.pressed = "false";
  s.mutate();
  assert.equal(s.clicks, 1);
  s.pressed = "true";
  s.mutate();
  assert.equal(s.clicks, 2);
  s.set(false);
  s.mutate();
  assert.equal(s.clicks, 2);
});

test("mobile switch fails closed for hidden, detached, disabled, unlabeled or ambiguous states", async t => {
  const s = await setup(t);
  for (const patch of [
    { pressed: null }, { pressed: "mixed" }, { pressed: "false" }, { visible: false },
    { disabled: true }, { labelled: false }, { inside: false }
  ]) {
    Object.assign(s, { pressed: "true", visible: true, labelled: true, disabled: false, inside: true }, patch);
    s.set(true);
    s.mutate();
    assert.equal(s.clicks, 0);
  }
  s.inside = true;
  s.sync();
  assert.equal(s.clicks, 1);
});

test("Autoplay keeps playlists, Shorts and search untouched and follows standalone playback", async t => {
  const s = await setup(t);
  for (const route of [
    "/watch?v=UOLEEkYO4MA&list=PLnormal", "/watch?v=UOLEEkYO4MA&list=&list=PLnormal",
    "/shorts/UOLEEkYO4MA", "/results?search_query=Misty", "/watch"
  ]) {
    window.location.href = "https://m.youtube.com" + route;
    s.set(true);
    s.sync();
    assert.equal(s.clicks, 0);
  }
  window.location.href = mobile;
  s.sync();
  assert.equal(s.clicks, 1);
  window.location.href = mobile + "&list=PLnormal";
  s.mutate();
  assert.equal(s.clicks, 1);
  assert.deepEqual(s.filter, []);
});

test("desktop still uses aria-checked independently of mobile state", async t => {
  const s = await setup(t, mobile.replace("m.youtube", "www.youtube"));
  s.checked = "false";
  s.set(true);
  assert.equal(s.clicks, 0);
  assert.ok(s.filter.includes("aria-checked"));
  s.pressed = "false";
  s.checked = "true";
  s.mutate();
  assert.equal(s.clicks, 1);
});
