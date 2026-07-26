// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  getElementVisibility,
  getTextSummary
} from "../../../../platform/dom/elementState.js";
import {
  getCardLinkKind,
  getPrimaryCardLink
} from "../evidence.js";

const EXPLICIT_ATTRIBUTE_SELECTORS = [
  ["attribute:data-is-mix", "[data-is-mix=\"true\"]"],
  ["attribute:list-type=mix", "[list-type=\"mix\" i]"],
  ["dom:content-id-RD", "[class*=\"content-id-RD\"]"],
  ["overlay:mix", "[class*=\"listlabel-mix\"]"],
  ["renderer:radio", "ytd-radio-renderer, ytd-compact-radio-renderer"]
];

const SYSTEM_MIX_LABEL_SELECTOR = [
  "yt-collections-stack",
  "[class*=\"listlabel\"]",
  ".ytBadgeShapeText",
  "[class*=\"BadgeShapeText\"]",
  "yt-thumbnail-overlay-bottom-panel-renderer",
  "ytd-thumbnail-overlay-bottom-panel-renderer",
  "ytd-thumbnail-overlay-side-panel-renderer"
].join(", ");

const PRIMARY_ACTION_KINDS = new Set(["primary", "title", "thumbnail"]);

export function isPreviouslyHandledMix({
  blockedMixKey = "",
  currentMixKey = "",
  rendererMarked = false,
  rendererReported = false
} = {}) {
  return rendererMarked &&
    rendererReported &&
    (!blockedMixKey || blockedMixKey === currentMixKey);
}

function matchesOrContains(element, selector) {
  return Boolean(
    element?.matches?.(selector) ||
    element?.querySelector?.(selector)
  );
}

function hasExactSystemMixLabel(element) {
  const labels = [
    ...(element?.matches?.(SYSTEM_MIX_LABEL_SELECTOR) ? [element] : []),
    ...Array.from(element?.querySelectorAll?.(SYSTEM_MIX_LABEL_SELECTOR) || [])
  ];

  return labels.some(label => {
    const text = getTextSummary(
      label.getAttribute?.("aria-label") ||
      label.getAttribute?.("title") ||
      label.textContent
    );
    return /^(?:my\s+)?mix(?:\s*(?:[-–—:·|]|\d).*)?$/i.test(text);
  });
}

export function collectExplicitMixSignals(element) {
  const signals = EXPLICIT_ATTRIBUTE_SELECTORS
    .filter(([, selector]) => matchesOrContains(element, selector))
    .map(([signal]) => signal);

  if (hasExactSystemMixLabel(element)) signals.push("label:system-mix");
  return signals;
}

export function evaluateBlockEligibility({
  directTarget = false,
  explicitSignals = [],
  linkKind = "secondary",
  triggerVisible = false
} = {}) {
  if (explicitSignals.length > 0) {
    return {
      eligible: true,
      reason: "explicit-mix-marker",
      explicitSignals,
      linkKind,
      triggerVisible
    };
  }

  if (directTarget) {
    return {
      eligible: true,
      reason: "direct-rd-target",
      explicitSignals,
      linkKind,
      triggerVisible
    };
  }

  if (triggerVisible && PRIMARY_ACTION_KINDS.has(linkKind)) {
    return {
      eligible: true,
      reason: "visible-primary-rd-action",
      explicitSignals,
      linkKind,
      triggerVisible
    };
  }

  return {
    eligible: false,
    reason: triggerVisible
      ? "secondary-rd-link-without-mix-marker"
      : "hidden-rd-link-without-mix-marker",
    explicitSignals,
    linkKind,
    triggerVisible
  };
}

export function getBlockEligibility(
  link,
  targetElement,
  { assumeTriggerVisible = false } = {}
) {
  const primaryLink = getPrimaryCardLink(targetElement);
  const linkKind = getCardLinkKind(link, primaryLink);
  const triggerVisible = assumeTriggerVisible ||
    Boolean(getElementVisibility(link)?.visible);

  return evaluateBlockEligibility({
    directTarget: link === targetElement,
    explicitSignals: collectExplicitMixSignals(targetElement),
    linkKind,
    triggerVisible
  });
}
