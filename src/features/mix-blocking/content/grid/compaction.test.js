// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { maintainHomeGrids } from "./compaction.js";

test("coalesces repeated home grid changes into one layout pass and preserves loading cards", () => {
  const originals = new Map();
  for (const name of ["document", "getComputedStyle", "window"]) {
    originals.set(name, {
      existed: Object.hasOwn(globalThis, name),
      value: globalThis[name]
    });
  }

  const frames = [];
  let childrenReads = 0;
  let placeholderRemoved = false;
  let hydratedTitle = null;
  const emptyContent = {
    children: [],
    textContent: "",
    querySelectorAll() { return []; }
  };
  const placeholder = {
    tagName: "YTD-RICH-ITEM-RENDERER",
    getAttribute() { return null; },
    getBoundingClientRect() { return { width: 200, height: 100 }; },
    querySelector(selector) {
      if (selector === ":scope > #content") return emptyContent;
      return selector.includes("h3 a[href]") ? hydratedTitle : null;
    },
    remove() { placeholderRemoved = true; }
  };
  const renderer = {};
  const grid = {
    get children() {
      childrenReads += 1;
      return [placeholder];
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
    querySelectorAll(selector) {
      return selector === "ytd-rich-item-renderer" ? [placeholder] : [];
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
    maintainHomeGrids(createRoot());

    assert.equal(childrenReads, 0);
    assert.equal(frames.length, 1);
    assert.equal(placeholderRemoved, false);

    hydratedTitle = { getBoundingClientRect: () => ({ width: 150, height: 20 }) };
    emptyContent.children.push(hydratedTitle);
    frames[0]();
    assert.equal(childrenReads, 1);
    assert.equal(placeholderRemoved, false);
  } finally {
    for (const [name, original] of originals) {
      if (original.existed) globalThis[name] = original.value;
      else delete globalThis[name];
    }
  }
});
