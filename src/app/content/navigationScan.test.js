// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import {
  createNavigationScanGate,
  finishNavigationScan
} from "./navigationScan.js";

test("folds flushed and pending handshake batches into the full scan once", async () => {
  const gate = createNavigationScanGate();
  const generation = gate.begin();
  let scanHealth = null;

  assert.equal(gate.defer({
    mutationBatches: 1,
    mutationsObserved: 12,
    rootsScanned: 4
  }), true);
  const pendingHealth = {
    mutationBatches: 1,
    mutationsObserved: 7,
    rootsScanned: 2
  };

  const scanned = await finishNavigationScan({
    isCurrentNavigation: () => gate.isCurrent(generation),
    async cleanCurrentMixUrl() {
      return false;
    },
    resetPending() {
      gate.defer(pendingHealth);
      return gate.complete(generation);
    },
    scanForMixes(health) {
      scanHealth = health;
    }
  });

  assert.equal(scanned, true);
  assert.deepEqual(scanHealth, {
    mutationBatches: 2,
    mutationsObserved: 19,
    rootsScanned: 6
  });
  assert.equal(gate.defer({ mutationsObserved: 1 }), false);
});

test("a superseding navigation owns the gate and drops prior-page health", () => {
  const gate = createNavigationScanGate();
  const first = gate.begin();
  gate.defer({ mutationsObserved: 10 });

  const second = gate.begin();
  gate.defer({ mutationsObserved: 3 });

  assert.equal(gate.isCurrent(first), false);
  assert.equal(gate.isCurrent(second), true);
  assert.equal(gate.complete(first), null);
  assert.deepEqual(gate.complete(second), { mutationsObserved: 3 });
});

test("discards mutations queued during navigation setup before the full scan", async () => {
  let pendingMutationBatch = false;
  let pendingAtScan = null;
  const calls = [];

  const scanned = await finishNavigationScan({
    isCurrentNavigation: () => true,
    async cleanCurrentMixUrl() {
      pendingMutationBatch = true;
      calls.push("clean");
      return false;
    },
    resetPending() {
      pendingMutationBatch = false;
      calls.push("reset");
    },
    scanForMixes() {
      pendingAtScan = pendingMutationBatch;
      calls.push("scan");
    }
  });

  assert.equal(scanned, true);
  assert.equal(pendingAtScan, false);
  assert.deepEqual(calls, ["clean", "reset", "scan"]);
});

test("does not clear or scan work after a newer navigation wins", async () => {
  let current = true;
  let resetCalls = 0;
  let scanCalls = 0;

  const scanned = await finishNavigationScan({
    isCurrentNavigation: () => current,
    async cleanCurrentMixUrl() {
      current = false;
      return false;
    },
    resetPending() {
      resetCalls += 1;
    },
    scanForMixes() {
      scanCalls += 1;
    }
  });

  assert.equal(scanned, false);
  assert.equal(resetCalls, 0);
  assert.equal(scanCalls, 0);
});
