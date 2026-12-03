// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import {
  isRelevantMixScanRoot,
  normalizeMixScanRoot
} from "./scanRoots.js";
import { handleMixLink } from "./blocking/blocker.js";

function createElement({
  matches = [],
  descendantMatches = [],
  renderer = null
} = {}) {
  const matchSet = new Set(matches);
  const descendantSet = new Set(descendantMatches);

  return {
    querySelectorAll() {
      return [];
    },
    querySelector(selector) {
      return [...descendantSet].some(value => selector.includes(value))
        ? {}
        : null;
    },
    matches(selector) {
      return [...matchSet].some(value => selector.includes(value));
    },
    closest(selector) {
      if (!renderer) return null;
      return selector.includes("yt-lockup-view-model") ? renderer : null;
    },
    getAttribute() {
      return "";
    }
  };
}

function withDomGlobals(callback) {
  const originals = new Map();

  for (const name of ["document", "window"]) {
    originals.set(name, {
      existed: Object.hasOwn(globalThis, name),
      value: globalThis[name]
    });
  }

  globalThis.document = { body: {} };
  globalThis.window = { location: { pathname: "/", href: "https://www.youtube.com/" } };

  try {
    callback();
  } finally {
    for (const [name, original] of originals) {
      if (original.existed) globalThis[name] = original.value;
      else delete globalThis[name];
    }
  }
}

test("treats content-id-RD class signals as relevant", () => {
  withDomGlobals(() => {
    const direct = createElement({ matches: ["content-id-RD"] });
    const nested = createElement({ descendantMatches: ["content-id-RD"] });

    assert.equal(isRelevantMixScanRoot(direct), true);
    assert.equal(isRelevantMixScanRoot(nested), true);
  });
});

test("keeps a blocked renderer relevant at flush without remaining Mix signals", () => {
  withDomGlobals(() => {
    const blockedRenderer = createElement({
      matches: ["data-mix-blocked"]
    });

    assert.equal(isRelevantMixScanRoot(blockedRenderer), true);
  });
});

test("normalizes a changed descendant back to its blocked renderer", () => {
  withDomGlobals(() => {
    const blockedRenderer = createElement({
      matches: ["content-id-RD", "data-mix-blocked"]
    });
    const changedLink = createElement({ renderer: blockedRenderer });

    assert.equal(normalizeMixScanRoot(changedLink), blockedRenderer);
  });
});

test("keeps href-removal mutations relevant for renderer restoration", () => {
  withDomGlobals(() => {
    const renderer = createElement({ matches: ["data-mix-blocked"] });
    const linkWithoutHref = createElement({ matches: ["a"] });

    assert.equal(isRelevantMixScanRoot(renderer, {
      target: linkWithoutHref,
      mutationType: "attributes",
      attributeName: "href"
    }), true);
  });
});

test("rechecks a renderer when its video-duration overlay changes", () => {
  withDomGlobals(() => {
    const renderer = createElement({ matches: ["data-mix-blocked"] });
    const overlay = createElement({
      matches: ["ytd-thumbnail-overlay-time-status-renderer"]
    });
    assert.equal(isRelevantMixScanRoot(renderer, {
      target: overlay,
      attributeName: "overlay-style"
    }), true);
  });
});

test("leaves a search section containing an unknown radio link intact", () => {
  withDomGlobals(() => {
    window.location.pathname = "/results";
    const link = createElement({ matches: ["a#thumbnail"] });
    const section = createElement({ descendantMatches: ["img"] });
    section.tagName = "SECTION";
    section.querySelectorAll = () => [link, {}];
    section.parentElement = document.body;
    link.href = "https://www.youtube.com/watch?v=unknown&list=RDunknown";
    link.getAttribute = () => link.href;
    link.parentElement = section;

    const result = handleMixLink(link, { captureCandidate: false });
    assert.equal(result.matched, true);
    assert.equal(result.removed, false);
    assert.equal(result.unresolved, true);
  });
});
