// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { observePageChanges } from "./observer.js";

function createNode(name, parent = null) {
  return {
    name,
    parent,
    nodeType: 1,
    isConnected: true,
    relevant: true,
    contains(candidate) {
      let current = candidate;
      while (current) {
        if (current === this) return true;
        current = current.parent;
      }
      return false;
    }
  };
}

function installObserverEnvironment() {
  const originalGlobals = new Map();
  const timers = new Map();
  const clearedTimers = [];
  const observers = [];
  let nextTimerId = 1;

  for (const name of ["document", "MutationObserver", "Node", "window"]) {
    originalGlobals.set(name, {
      existed: Object.hasOwn(globalThis, name),
      value: globalThis[name]
    });
  }

  globalThis.Node = { ELEMENT_NODE: 1 };
  globalThis.document = {
    documentElement: { name: "documentElement" }
  };
  globalThis.window = {
    setTimeout(callback, delay) {
      const id = nextTimerId;
      nextTimerId += 1;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) {
      clearedTimers.push(id);
      timers.delete(id);
    }
  };
  globalThis.MutationObserver = class {
    constructor(callback) {
      this.callback = callback;
      this.disconnected = false;
      observers.push(this);
    }

    observe(target, options) {
      this.observedTarget = target;
      this.observedOptions = options;
    }

    disconnect() {
      this.disconnected = true;
    }
  };

  return {
    emit(mutations) {
      assert.equal(observers.length, 1);
      observers[0].callback(mutations);
    },
    flushOnlyTimer() {
      assert.equal(timers.size, 1);
      const [[id, timer]] = timers;
      timers.delete(id);
      timer.callback();
      return { id, delay: timer.delay };
    },
    get timers() {
      return timers;
    },
    get clearedTimers() {
      return clearedTimers;
    },
    restore() {
      for (const [name, original] of originalGlobals) {
        if (original.existed) globalThis[name] = original.value;
        else delete globalThis[name];
      }
    }
  };
}

function childListMutation(...addedNodes) {
  return {
    type: "childList",
    target: addedNodes[0] || null,
    addedNodes
  };
}

test("rechecks a hidden card after a deletion without rescanning the surrounding feed", () => {
  const environment = installObserverEnvironment();
  try {
    const deliveries = [];
    const feed = createNode("feed");
    const blocked = createNode("blocked", feed);
    const cover = createNode("cover", blocked);
    observePageChanges(roots => deliveries.push(roots), {
      removalRoot: target => blocked.contains(target) ? blocked : null
    });
    const remove = target => ({
      type: "childList", target, addedNodes: [], removedNodes: [createNode("old marker")]
    });
    environment.emit([remove(cover), remove(cover), remove(feed)]);
    environment.flushOnlyTimer();
    assert.deepEqual(deliveries, [[blocked]]);
  } finally {
    environment.restore();
  }
});

test("uses one fixed 100 ms window and coalesces roots", () => {
  const environment = installObserverEnvironment();

  try {
    const deliveries = [];
    const parent = createNode("parent");
    const child = createNode("child", parent);
    observePageChanges(
      (roots, health) => deliveries.push({ roots, health }),
      {
        normalizeRoot: root => root,
        isRelevantRoot: root => root.relevant
      }
    );

    environment.emit([childListMutation(parent)]);
    const [firstTimerId] = environment.timers.keys();
    environment.emit([childListMutation(child)]);

    assert.equal(environment.timers.size, 1);
    assert.equal([...environment.timers.keys()][0], firstTimerId);
    const flushed = environment.flushOnlyTimer();

    assert.equal(flushed.delay, 100);
    assert.equal(deliveries.length, 1);
    assert.deepEqual(deliveries[0].roots, [parent]);
    assert.equal(deliveries[0].health.mutationBatches, 1);
    assert.equal(deliveries[0].health.mutationsObserved, 2);
    assert.equal(deliveries[0].health.rootsQueued, 1);
    assert.equal(deliveries[0].health.rootsCoalesced, 1);
    assert.equal(deliveries[0].health.rootsScanned, 1);
  } finally {
    environment.restore();
  }
});

test("delivers health for a batch containing only irrelevant roots", () => {
  const environment = installObserverEnvironment();

  try {
    const deliveries = [];
    const irrelevant = createNode("irrelevant");
    observePageChanges(
      (roots, health) => deliveries.push({ roots, health }),
      {
        normalizeRoot: root => root,
        isRelevantRoot: () => false
      }
    );

    environment.emit([childListMutation(irrelevant)]);
    environment.flushOnlyTimer();

    assert.deepEqual(deliveries[0].roots, []);
    assert.equal(deliveries[0].health.mutationBatches, 1);
    assert.equal(deliveries[0].health.mutationsObserved, 1);
    assert.equal(deliveries[0].health.rootsSkipped, 1);
    assert.equal(deliveries[0].health.rootsScanned, 0);
  } finally {
    environment.restore();
  }
});

test("resetPending cancels the old batch before a new session queues work", () => {
  const environment = installObserverEnvironment();

  try {
    const deliveries = [];
    const oldRoot = createNode("old");
    const newRoot = createNode("new");
    const pageObserver = observePageChanges(
      (roots, health) => deliveries.push({ roots, health }),
      {
        normalizeRoot: root => root,
        isRelevantRoot: root => root.relevant
      }
    );

    environment.emit([childListMutation(oldRoot)]);
    const [oldTimerId] = environment.timers.keys();
    const discarded = pageObserver.resetPending();

    assert.equal(discarded.mutationBatches, 1);
    assert.equal(discarded.mutationsObserved, 1);
    assert.equal(discarded.rootsQueued, 1);
    assert.equal(discarded.rootsScanned, 1);
    assert.deepEqual(environment.clearedTimers, [oldTimerId]);
    assert.equal(environment.timers.size, 0);

    environment.emit([childListMutation(newRoot)]);
    environment.flushOnlyTimer();

    assert.equal(deliveries.length, 1);
    assert.deepEqual(deliveries[0].roots, [newRoot]);
    assert.equal(deliveries[0].health.mutationsObserved, 1);
    assert.equal(deliveries[0].health.rootsQueued, 1);
  } finally {
    environment.restore();
  }
});

test("resetPending does not return a batch that already flushed", () => {
  const environment = installObserverEnvironment();

  try {
    const root = createNode("flushed");
    const pageObserver = observePageChanges(
      () => {},
      {
        normalizeRoot: candidate => candidate,
        isRelevantRoot: candidate => candidate.relevant
      }
    );

    environment.emit([childListMutation(root)]);
    environment.flushOnlyTimer();
    const pending = pageObserver.resetPending();

    assert.equal(pending.mutationBatches, 0);
    assert.equal(pending.mutationsObserved, 0);
    assert.equal(pending.rootsQueued, 0);
    assert.equal(pending.rootsScanned, 0);
  } finally {
    environment.restore();
  }
});

test("counts roots disconnected before flush", () => {
  const environment = installObserverEnvironment();

  try {
    const deliveries = [];
    const root = createNode("removed");
    observePageChanges(
      (roots, health) => deliveries.push({ roots, health }),
      {
        normalizeRoot: candidate => candidate,
        isRelevantRoot: candidate => candidate.relevant
      }
    );

    environment.emit([childListMutation(root)]);
    root.isConnected = false;
    environment.flushOnlyTimer();

    assert.deepEqual(deliveries[0].roots, []);
    assert.equal(deliveries[0].health.rootsDisconnected, 1);
    assert.equal(deliveries[0].health.rootsScanned, 0);
  } finally {
    environment.restore();
  }
});

test("counts a root that becomes irrelevant before flush", () => {
  const environment = installObserverEnvironment();

  try {
    const deliveries = [];
    const root = createNode("changed");
    observePageChanges(
      (roots, health) => deliveries.push({ roots, health }),
      {
        normalizeRoot: candidate => candidate,
        isRelevantRoot: candidate => candidate.relevant
      }
    );

    environment.emit([childListMutation(root)]);
    root.relevant = false;
    environment.flushOnlyTimer();

    assert.deepEqual(deliveries[0].roots, []);
    assert.equal(deliveries[0].health.rootsIrrelevantAtFlush, 1);
    assert.equal(deliveries[0].health.rootsScanned, 0);
  } finally {
    environment.restore();
  }
});
