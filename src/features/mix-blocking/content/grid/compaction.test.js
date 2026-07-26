// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { maintainHomeGrids } from "./compaction.js";

test("maintains a shared home grid once per scan phase", () => {
  const originals = new Map();
  for (const name of ["document", "getComputedStyle", "window"]) {
    originals.set(name, {
      existed: Object.hasOwn(globalThis, name),
      value: globalThis[name]
    });
  }

  const frames = [];
  let childrenReads = 0;
  const renderer = {};
  const grid = {
    get children() {
      childrenReads += 1;
      return [];
    },
    closest() {
      return renderer;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    }
  };
  const createRoot = () => ({
    closest() {
      return grid;
    },
    matches() {
      return false;
    },
    querySelectorAll() {
      return [];
    }
  });

  globalThis.document = {};
  globalThis.getComputedStyle = () => ({
    getPropertyValue() {
      return "4";
    }
  });
  globalThis.window = {
    location: { pathname: "/" },
    requestAnimationFrame(callback) {
      frames.push(callback);
      return frames.length;
    }
  };

  try {
    maintainHomeGrids([createRoot(), createRoot()]);

    assert.equal(childrenReads, 1);
    assert.equal(frames.length, 1);

    frames[0]();
    assert.equal(childrenReads, 2);
  } finally {
    for (const [name, original] of originals) {
      if (original.existed) globalThis[name] = original.value;
      else delete globalThis[name];
    }
  }
});
