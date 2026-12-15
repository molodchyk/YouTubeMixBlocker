// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { findRendererContainer } from "./targetResolver.js";
import { MOBILE_RADIO_OVERLAY, RADIO_RENDERERS } from "./renderers.js";

const POTENTIAL_MIX_SELECTOR = [
  "a[href]",
  "[data-mix-blocked=\"true\"]",
  RADIO_RENDERERS,
  MOBILE_RADIO_OVERLAY,
  "[data-is-mix=\"true\"]",
  "[list-type=\"mix\" i]",
  "yt-collection-thumbnail-view-model",
  "yt-collections-stack",
  "[class*=\"listlabel-mix\"]",
  "[class*=\"content-id-RD\"]",
  "yt-thumbnail-overlay-bottom-panel-renderer",
  "ytd-thumbnail-overlay-bottom-panel-renderer",
  "ytd-thumbnail-overlay-side-panel-renderer"
].join(", ");

const MIX_MARKER_SELECTOR = [
  RADIO_RENDERERS,
  MOBILE_RADIO_OVERLAY,
  "[data-is-mix]",
  "[list-type]",
  "yt-collection-thumbnail-view-model",
  "yt-collections-stack",
  "[class*=\"listlabel-mix\"]",
  "[class*=\"content-id-RD\"]"
].join(", ");

export function findBlockedRoot(element) {
  return element?.closest?.("[data-mix-blocked='true']") || null;
}

export function normalizeMixScanRoot(element) {
  if (!element || element === document) return element;
  return findBlockedRoot(element) ||
    findRendererContainer(element) ||
    element;
}

export function isRelevantMixScanRoot(root, context = {}) {
  if (!root?.querySelectorAll) return false;
  if (root === document) return true;

  const target = context.target || root;
  const attributeName = context.attributeName || "";

  if (attributeName === "href") {
    return Boolean(target.matches?.("a"));
  }
  if (attributeName === "overlay-style") {
    return Boolean(target.matches?.("ytd-thumbnail-overlay-time-status-renderer"));
  }
  if (["data-is-mix", "list-type"].includes(attributeName)) return true;
  if (["aria-label", "title"].includes(attributeName)) {
    const value = target.getAttribute?.(attributeName) || "";
    return /\bmix\b/i.test(value) ||
      Boolean(target.matches?.(MIX_MARKER_SELECTOR));
  }

  return Boolean(
    root.matches?.(POTENTIAL_MIX_SELECTOR) ||
    root.querySelector?.(POTENTIAL_MIX_SELECTOR)
  );
}
