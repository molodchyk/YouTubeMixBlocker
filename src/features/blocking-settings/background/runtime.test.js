// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  getBlockingSettings,
  setBlockingPaused,
  setBlockingPreset,
  updateBlockingSettings
} from "./runtime.js";
import {
  BLOCKING_PREFERENCES_KEY,
  LINKS_ONLY_BLOCKING_RULES,
  STRICT_BLOCKING_RULES,
  createBlockingPolicy
} from "../core/model.js";
import { BLOCKING_PAUSE_DURATION, PAUSED_UNTIL_RESUMED } from "../core/pause.js";

let storage;
let installation;
let policy;

beforeEach(() => {
  storage = {};
  policy = {};
  installation = { installType: "normal", mayDisable: true };
  globalThis.chrome = {
    management: { getSelf: async () => installation },
    storage: {
      local: {
        get: async key => ({ [key]: structuredClone(storage[key]) }),
        set: async fields => Object.assign(storage, structuredClone(fields))
      },
      managed: { get: async () => structuredClone(policy) }
    }
  };
});

function forceInstall() {
  installation = { installType: "admin", mayDisable: false };
}

test("a popup preset round trip preserves every custom choice across a restart", async () => {
  const custom = { ...STRICT_BLOCKING_RULES, search: false, hidePlaylistCards: true };
  storage[BLOCKING_PREFERENCES_KEY] = { rules: custom, lockOnForceInstall: true };
  assert.equal((await getBlockingSettings()).hasCustomPreset, true);
  const links = await setBlockingPreset("links");
  assert.deepEqual(links.blockingSettings.rules, LINKS_ONLY_BLOCKING_RULES);
  assert.equal(links.blockingSettings.hasCustomPreset, true);
  const fresh = await import("./runtime.js?presets");
  await fresh.setBlockingPreset("strict");
  const result = await fresh.setBlockingPreset("custom");
  assert.equal(result.ok, true);
  assert.deepEqual(result.blockingSettings.rules, custom);
  assert.equal(result.blockingSettings.lockOnForceInstall, true);
});

test("the most recent custom combination survives a pause and queued changes", async () => {
  await updateBlockingSettings({ rules: { recommendations: false } });
  await setBlockingPaused(true, true);
  const [changed] = await Promise.all([
    updateBlockingSettings({ rules: { endScreen: false, cleanMixLinks: false } }),
    setBlockingPreset("links"),
    setBlockingPreset("custom")
  ]);
  assert.deepEqual((await getBlockingSettings()).rules, changed.blockingSettings.rules);
  assert.equal((await getBlockingSettings()).pausedUntil, PAUSED_UNTIL_RESUMED);
});

test("a preset change will not invent missing choices or restore a partial record", async () => {
  storage[BLOCKING_PREFERENCES_KEY] = { rules: STRICT_BLOCKING_RULES, customRules: { search: false } };
  for (const preset of ["custom", "unrecognised", null, { rules: {} }]) {
    assert.equal((await setBlockingPreset(preset)).ok, false);
  }
  assert.deepEqual((await getBlockingSettings()).rules, STRICT_BLOCKING_RULES);
});

test("both locks reject presets, and releasing them keeps the saved choice", async () => {
  const custom = { ...STRICT_BLOCKING_RULES, cleanMixLinks: false };
  await updateBlockingSettings({ rules: custom, lockOnForceInstall: true });
  await setBlockingPreset("links");
  forceInstall();
  assert.equal((await setBlockingPreset("custom")).ok, false);
  policy = createBlockingPolicy(STRICT_BLOCKING_RULES);
  assert.equal((await setBlockingPreset("links")).ok, false);
  assert.deepEqual((await getBlockingSettings()).rules, STRICT_BLOCKING_RULES);
  policy = { lockBlockingSettings: false };
  assert.deepEqual((await setBlockingPreset("custom")).blockingSettings.rules, custom);
});

test("existing installs start Strict and can change independent rules", async () => {
  assert.deepEqual((await getBlockingSettings()).rules, STRICT_BLOCKING_RULES);
  const [first, second] = await Promise.all([
    updateBlockingSettings({ rules: { search: false, cleanMixLinks: "false" } }),
    updateBlockingSettings({ rules: { endScreen: false } })
  ]);
  assert.equal(first.ok, true);
  assert.deepEqual(second.blockingSettings.rules, {
    ...STRICT_BLOCKING_RULES,
    search: false,
    endScreen: false
  });
});

test("preparation freezes the latest saved choices when the copy becomes force-installed", async () => {
  const prepared = await updateBlockingSettings({
    lockOnForceInstall: true,
    rules: { recommendations: false, cleanMixLinks: false }
  });
  assert.equal(prepared.blockingSettings.lockSource, null);
  await updateBlockingSettings({ rules: { search: false } });

  forceInstall();
  const denied = await updateBlockingSettings({
    lockOnForceInstall: false,
    rules: { recommendations: true }
  });
  assert.equal(denied.ok, false);
  const frozen = denied.blockingSettings.rules;
  assert.deepEqual(frozen, {
    ...STRICT_BLOCKING_RULES,
    recommendations: false,
    search: false,
    cleanMixLinks: false
  });
  assert.deepEqual(storage[BLOCKING_PREFERENCES_KEY].frozenRules, frozen);

  const restarted = await import("./runtime.js?restarted");
  assert.deepEqual(await restarted.getBlockingSettings(), {
    rules: frozen,
    lockSource: "prepared",
    forceInstalled: true,
    lockOnForceInstall: true,
    pausedUntil: 0
  });
  assert.equal((await restarted.updateBlockingSettings({ rules: STRICT_BLOCKING_RULES })).ok, false);
});

test("a fresh force-install enforces the exported policy and tracks administrator changes", async () => {
  policy = createBlockingPolicy({ search: false, watchSidebar: false });
  assert.equal((await getBlockingSettings()).lockSource, null);
  forceInstall();

  const locked = await getBlockingSettings();
  assert.equal(locked.lockSource, "policy");
  assert.deepEqual(locked.rules, policy.blockingRules);
  assert.equal((await updateBlockingSettings({ rules: { search: true } })).ok, false);

  policy.blockingRules.search = true;
  assert.equal((await getBlockingSettings()).rules.search, true);
  policy.lockBlockingSettings = false;
  assert.equal((await updateBlockingSettings({ rules: { search: false } })).ok, true);
  assert.equal((await getBlockingSettings()).lockSource, null);
});

test("a force-install alone leaves the blocking rules editable", async () => {
  forceInstall();
  assert.equal((await getBlockingSettings()).lockSource, null);
  assert.equal((await updateBlockingSettings({ lockOnForceInstall: true })).ok, false);
  assert.equal((await updateBlockingSettings({ rules: { cleanMixLinks: false } })).ok, true);
});

test("a pause survives reinitialization and expires with the latest saved choices", async t => {
  const start = 1_800_000_000_000;
  t.mock.timers.enable({ apis: ["Date"], now: start });
  const deadline = start + BLOCKING_PAUSE_DURATION;
  const paused = await setBlockingPaused(true);
  assert.equal(paused.ok, true);
  assert.equal(paused.blockingSettings.pausedUntil, deadline);

  t.mock.timers.setTime(start + 60_000);
  const restarted = await import("./runtime.js?paused");
  assert.equal((await restarted.getBlockingSettings()).pausedUntil, deadline);
  assert.equal((await restarted.setBlockingPaused(true)).blockingSettings.pausedUntil, deadline);
  const updated = await restarted.updateBlockingSettings({ rules: { search: false } });
  assert.equal(updated.blockingSettings.pausedUntil, deadline);

  t.mock.timers.setTime(deadline);
  const resumed = await restarted.getBlockingSettings();
  assert.equal(resumed.pausedUntil, 0);
  assert.deepEqual(resumed.rules, { ...STRICT_BLOCKING_RULES, search: false });
  assert.equal(Object.hasOwn(storage[BLOCKING_PREFERENCES_KEY], "pausedUntil"), false);
});

test("resuming early removes the pause and keeps the configured rules", async () => {
  await updateBlockingSettings({ rules: { cleanMixLinks: false } });
  await setBlockingPaused(true);
  const resumed = await setBlockingPaused(false);
  assert.equal(resumed.ok, true);
  assert.equal(resumed.blockingSettings.pausedUntil, 0);
  assert.deepEqual(resumed.blockingSettings.rules, { ...STRICT_BLOCKING_RULES, cleanMixLinks: false });
});

test("manual pause survives reinitialization and the passage of time", async t => {
  const start = 1_800_000_000_000;
  t.mock.timers.enable({ apis: ["Date"], now: start });
  const paused = await setBlockingPaused(true, true);
  assert.equal(paused.blockingSettings.pausedUntil, PAUSED_UNTIL_RESUMED);

  t.mock.timers.setTime(start + 24 * 60 * 60 * 1000);
  const restarted = await import("./runtime.js?manual-pause");
  assert.equal((await restarted.getBlockingSettings()).pausedUntil, PAUSED_UNTIL_RESUMED);
  assert.equal((await restarted.setBlockingPaused(false)).blockingSettings.pausedUntil, 0);
});

test("activating a prepared lock cancels an active pause", async () => {
  await updateBlockingSettings({ lockOnForceInstall: true, rules: { search: false } });
  await setBlockingPaused(true);
  forceInstall();

  const denied = await setBlockingPaused(true);
  assert.equal(denied.ok, false);
  assert.equal(denied.blockingSettings.pausedUntil, 0);
  assert.equal(denied.blockingSettings.lockSource, "prepared");
  assert.equal(denied.blockingSettings.rules.search, false);
  assert.equal(Object.hasOwn(storage[BLOCKING_PREFERENCES_KEY], "pausedUntil"), false);
});

test("activating a policy lock cancels the pause even if the policy is later unlocked", async () => {
  forceInstall();
  assert.equal((await setBlockingPaused(true, true)).ok, true);
  policy = createBlockingPolicy({ watchSidebar: false });

  const denied = await setBlockingPaused(true, true);
  assert.equal(denied.ok, false);
  assert.equal(denied.blockingSettings.lockSource, "policy");
  assert.equal(denied.blockingSettings.pausedUntil, 0);
  policy.lockBlockingSettings = false;
  assert.equal((await getBlockingSettings()).pausedUntil, 0);
  assert.equal((await setBlockingPaused(true)).ok, true);
});
