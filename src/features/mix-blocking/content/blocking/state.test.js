// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { PLAYLIST_LINK_SELECTOR } from "../../core/mixUrl.js";
import {
  markRendererBlocked,
  restoreRecycledBlockedRenderers
} from "./state.js";

globalThis.getComputedStyle = element => ({
  display: element.computedDisplay || "block",
  opacity: "1",
  visibility: "visible"
});

function createLink(href, { visible = true } = {}) {
  return {
    href,
    getAttribute(name) {
      return name === "href" ? this.href : null;
    },
    getBoundingClientRect() {
      return {
        height: visible ? 100 : 0,
        width: visible ? 100 : 0,
        x: 0,
        y: 0
      };
    },
    matches() {
      return false;
    }
  };
}

function createStyle() {
  const values = new Map();
  const priorities = new Map();

  return {
    getPropertyPriority(name) {
      return priorities.get(name) || "";
    },
    getPropertyValue(name) {
      return values.get(name) || "";
    },
    removeProperty(name) {
      values.delete(name);
      priorities.delete(name);
    },
    setProperty(name, value, priority = "") {
      values.set(name, value);
      priorities.set(name, priority);
    }
  };
}

function createRenderer(triggerLink, links = triggerLink ? [triggerLink] : []) {
  const attributes = new Map();
  const renderer = {
    hidden: false,
    style: createStyle(),
    contains(element) {
      return links.includes(element);
    },
    getAttribute(name) {
      return attributes.get(name) || "";
    },
    hasAttribute(name) {
      return attributes.has(name);
    },
    matches(selector) {
      return selector.includes("data-mix-blocked") &&
        attributes.get("data-mix-blocked") === "true";
    },
    querySelector(selector) {
      if (selector === "a[href*=\"/watch?v=\"]") {
        return links.find(link => link.href) || null;
      }
      return null;
    },
    querySelectorAll(selector) {
      if (selector.includes("data-mix-blocked")) return [];
      if (selector === PLAYLIST_LINK_SELECTOR) return links.filter(link => link.href);
      return [];
    },
    removeAttribute(name) {
      attributes.delete(name);
    },
    setAttribute(name, value) {
      attributes.set(name, String(value));
    }
  };
  return renderer;
}

function hideEndScreenForTest(renderer) {
  renderer.hidden = true;
  renderer.setAttribute("aria-hidden", "true");
  renderer.removeAttribute("href");
  renderer.removeAttribute("target");
  renderer.style.setProperty("display", "none", "important");
  renderer.style.setProperty("visibility", "hidden", "important");
  renderer.style.setProperty("pointer-events", "none", "important");
}

test("restores a soft-blocked renderer when its trigger is recycled", () => {
  const triggerLink = createLink(
    "https://www.youtube.com/watch?v=a&list=RDa"
  );
  const renderer = createRenderer(triggerLink);

  markRendererBlocked(renderer, {
    action: "soft-collapse-renderer",
    mixKey: "a|RDa",
    triggerLink
  });
  renderer.hidden = true;
  renderer.style.setProperty("display", "none", "important");
  triggerLink.href = "https://www.youtube.com/watch?v=ordinary";

  const restored = restoreRecycledBlockedRenderers(
    [renderer],
    "https://www.youtube.com/"
  );

  assert.equal(restored, 1);
  assert.equal(renderer.hidden, false);
  assert.equal(renderer.style.getPropertyValue("display"), "");
  assert.equal(renderer.getAttribute("data-mix-blocked"), "");
});

test("keeps a blocked renderer hidden while its trigger is still a Mix", () => {
  const triggerLink = createLink(
    "https://www.youtube.com/watch?v=a&list=RDa"
  );
  const renderer = createRenderer(triggerLink);

  markRendererBlocked(renderer, {
    action: "soft-collapse-renderer",
    mixKey: "a|RDa",
    triggerLink
  });
  renderer.hidden = true;
  renderer.style.setProperty("display", "none", "important");

  const restored = restoreRecycledBlockedRenderers(
    [renderer],
    "https://www.youtube.com/"
  );

  assert.equal(restored, 0);
  assert.equal(renderer.hidden, true);
  assert.equal(renderer.getAttribute("data-mix-blocked"), "true");
});

test("restores a hidden Mix when the user turns off its surface", () => {
  const link = createLink("https://www.youtube.com/watch?v=a&list=RDa");
  const renderer = createRenderer(link);
  markRendererBlocked(renderer, {
    action: "soft-collapse-renderer",
    mixKey: "a|RDa",
    surface: "search",
    triggerLink: link
  });
  renderer.hidden = true;
  renderer.style.setProperty("display", "none", "important");

  assert.equal(restoreRecycledBlockedRenderers(
    [renderer],
    "https://www.youtube.com/results",
    { search: false, recommendations: true }
  ), 1);
  assert.equal(renderer.hidden, false);
  assert.equal(renderer.style.getPropertyValue("display"), "");
  assert.equal(renderer.hasAttribute("data-mix-blocked"), false);
});

test("restores a recycled single video even when its radio URL stays the same", () => {
  const link = createLink("https://www.youtube.com/watch?v=a&list=RDa");
  const renderer = createRenderer(link);
  markRendererBlocked(renderer, {
    action: "soft-collapse-renderer",
    mixKey: "a|RDa",
    triggerLink: link
  });
  renderer.hidden = true;
  renderer.style.setProperty("display", "none", "important");

  const find = renderer.querySelector;
  renderer.querySelector = selector => (
    selector === "yt-thumbnail-view-model" ? {} : find(selector)
  );
  const restored = restoreRecycledBlockedRenderers(
    [renderer],
    "https://www.youtube.com/"
  );

  assert.equal(restored, 1);
  assert.equal(renderer.hidden, false);
  assert.equal(renderer.hasAttribute("data-mix-blocked"), false);
});

test("restores when only a stale secondary Mix link remains", () => {
  const triggerLink = createLink(
    "https://www.youtube.com/watch?v=a&list=RDa"
  );
  const secondLink = createLink(
    "https://www.youtube.com/watch?v=a&list=RDa",
    { visible: false }
  );
  const renderer = createRenderer(triggerLink, [triggerLink, secondLink]);

  markRendererBlocked(renderer, {
    action: "soft-collapse-renderer",
    mixKey: "a|RDa",
    triggerLink
  });
  renderer.hidden = true;
  renderer.style.setProperty("display", "none", "important");
  triggerLink.href = "https://www.youtube.com/watch?v=ordinary";

  const restored = restoreRecycledBlockedRenderers(
    [renderer],
    "https://www.youtube.com/"
  );

  assert.equal(restored, 1);
  assert.equal(renderer.hidden, false);
  assert.equal(renderer.getAttribute("data-mix-blocked"), "");
});

test("restores before handling a different visible primary Mix identity", () => {
  const triggerLink = createLink(
    "https://www.youtube.com/watch?v=a&list=RDa"
  );
  const renderer = createRenderer(triggerLink);

  markRendererBlocked(renderer, {
    action: "soft-collapse-renderer",
    mixKey: "a|RDa",
    triggerLink
  });
  renderer.hidden = true;
  renderer.style.setProperty("display", "none", "important");
  triggerLink.href = "https://www.youtube.com/watch?v=b&list=RDb";

  const restored = restoreRecycledBlockedRenderers(
    [renderer],
    "https://www.youtube.com/"
  );

  assert.equal(restored, 1);
  assert.equal(renderer.hidden, false);
  assert.equal(renderer.getAttribute("data-mix-blocked"), "");
});

test("does not restore an end-screen anchor after its own href removal", () => {
  const renderer = createRenderer(null);
  renderer.setAttribute("href", "https://www.youtube.com/watch?v=a&list=RDa");
  renderer.setAttribute("target", "_blank");

  markRendererBlocked(renderer, {
    action: "hide-end-screen-suggestion",
    mixKey: "a|RDa",
    triggerLink: renderer
  });
  hideEndScreenForTest(renderer);

  const restored = restoreRecycledBlockedRenderers(
    [renderer],
    "https://www.youtube.com/watch?v=playing"
  );

  assert.equal(restored, 0);
  assert.equal(renderer.hidden, true);
  assert.equal(renderer.getAttribute("data-mix-blocked"), "true");
  assert.equal(renderer.hasAttribute("href"), false);
});

test("restores an end-screen anchor reused for an ordinary video", () => {
  const renderer = createRenderer(null);
  renderer.setAttribute("href", "https://www.youtube.com/watch?v=a&list=RDa");
  renderer.setAttribute("target", "_blank");
  renderer.style.setProperty("visibility", "visible");

  markRendererBlocked(renderer, {
    action: "hide-end-screen-suggestion",
    mixKey: "a|RDa",
    triggerLink: renderer
  });
  hideEndScreenForTest(renderer);
  renderer.setAttribute("href", "https://www.youtube.com/watch?v=ordinary");

  const restored = restoreRecycledBlockedRenderers(
    [renderer],
    "https://www.youtube.com/watch?v=playing"
  );

  assert.equal(restored, 1);
  assert.equal(renderer.hidden, false);
  assert.equal(
    renderer.getAttribute("href"),
    "https://www.youtube.com/watch?v=ordinary"
  );
  assert.equal(renderer.getAttribute("target"), "_blank");
  assert.equal(renderer.hasAttribute("aria-hidden"), false);
  assert.equal(renderer.style.getPropertyValue("display"), "");
  assert.equal(renderer.style.getPropertyValue("visibility"), "visible");
  assert.equal(renderer.style.getPropertyValue("pointer-events"), "");
  assert.equal(renderer.getAttribute("data-mix-blocked"), "");
});
