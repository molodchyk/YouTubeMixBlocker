// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import {
  addCoalescedRoot,
  takeConnectedRoots
} from "./rootQueue.js";

function createNode(name, parent = null) {
  const node = {
    name,
    parent,
    isConnected: true,
    contains(candidate) {
      let current = candidate;
      while (current) {
        if (current === node) return true;
        current = current.parent;
      }
      return false;
    }
  };
  return node;
}

test("keeps a minimal ancestor root set in either insertion order", () => {
  const parent = createNode("parent");
  const child = createNode("child", parent);
  const roots = new Set();

  addCoalescedRoot(roots, child);
  const promoted = addCoalescedRoot(roots, parent);
  assert.deepEqual([...roots], [parent]);
  assert.equal(promoted.removed, 1);

  roots.clear();
  addCoalescedRoot(roots, parent);
  const covered = addCoalescedRoot(roots, child);
  assert.deepEqual([...roots], [parent]);
  assert.equal(covered.covered, true);
});

test("retains siblings and discards disconnected roots at flush", () => {
  const parent = createNode("parent");
  const left = createNode("left", parent);
  const right = createNode("right", parent);
  const roots = new Set();

  addCoalescedRoot(roots, left);
  addCoalescedRoot(roots, right);
  right.isConnected = false;

  assert.deepEqual(takeConnectedRoots(roots), [left]);
  assert.equal(roots.size, 0);
});

test("does not duplicate an identical queued root", () => {
  const root = createNode("root");
  const roots = new Set();

  const first = addCoalescedRoot(roots, root);
  const duplicate = addCoalescedRoot(roots, root);

  assert.equal(first.added, true);
  assert.equal(duplicate.covered, true);
  assert.deepEqual([...roots], [root]);
});

test("a document-like ancestor supersedes every queued descendant", () => {
  const documentRoot = createNode("document");
  const parent = createNode("parent", documentRoot);
  const child = createNode("child", parent);
  const sibling = createNode("sibling", documentRoot);
  const roots = new Set([child, sibling]);

  const result = addCoalescedRoot(roots, documentRoot);

  assert.equal(result.removed, 2);
  assert.deepEqual([...roots], [documentRoot]);
});

test("retains the current document root even when it lacks connectivity state", () => {
  const originalDocument = globalThis.document;
  const documentRoot = createNode("document");
  documentRoot.isConnected = false;
  globalThis.document = documentRoot;

  try {
    const roots = new Set([documentRoot]);
    assert.deepEqual(takeConnectedRoots(roots), [documentRoot]);
    assert.equal(roots.size, 0);
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
});
