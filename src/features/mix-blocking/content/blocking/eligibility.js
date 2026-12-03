// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  getTextSummary,
  isVisibleBox
} from "../../../../platform/dom/elementState.js";
import { getMixUrlDetails } from "../../core/mixUrl.js";
import {
  getCardLinkKind,
  getPrimaryCardLink,
  TITLE_CARD_LINK_SELECTOR
} from "../evidence.js";
import { findEndScreenSuggestion } from "../surface.js";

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

export const EXPLICIT_MIX_SIGNAL_SELECTOR = [
  ...EXPLICIT_ATTRIBUTE_SELECTORS.map(([, selector]) => selector),
  SYSTEM_MIX_LABEL_SELECTOR
].join(", ");

const PRIMARY_ACTION_KINDS = new Set(["primary", "title", "thumbnail"]);
const COLLECTION_THUMBNAIL_SELECTOR =
  "yt-collection-thumbnail-view-model, yt-collections-stack, .ytLockupViewModelCollectionStack2";
const VIDEO_THUMBNAIL_SIGNALS = [
  ["thumbnail:single-video", "yt-thumbnail-view-model"],
  ["thumbnail:video-duration", "ytd-thumbnail-overlay-time-status-renderer[overlay-style=\"DEFAULT\"]"]
];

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

export function collectStandaloneVideoSignals(
  element,
  radioLink,
  primaryLink = getPrimaryCardLink(element)
) {
  if (matchesOrContains(element, COLLECTION_THUMBNAIL_SELECTOR)) return [];

  const signals = VIDEO_THUMBNAIL_SIGNALS
    .filter(([, selector]) => matchesOrContains(element, selector))
    .map(([signal]) => signal);

  if (
    primaryLink !== radioLink &&
    primaryLink?.matches?.(TITLE_CARD_LINK_SELECTOR) &&
    isVisibleBox(primaryLink)
  ) {
    const { videoId, listId } = getMixUrlDetails(primaryLink.href);
    if (videoId && !listId && videoId === getMixUrlDetails(radioLink.href).videoId) {
      signals.push("link:standalone-title");
    }
  }
  return signals;
}

export function evaluateBlockEligibility({
  directTarget = false,
  explicitSignals = [],
  standaloneSignals = [],
  linkKind = "secondary",
  triggerVisible = false
} = {}) {
  const evidence = { explicitSignals, standaloneSignals, linkKind, triggerVisible };

  if (explicitSignals.length > 0) {
    return {
      ...evidence,
      eligible: true,
      reason: "explicit-mix-marker"
    };
  }

  if (directTarget) {
    return {
      ...evidence,
      eligible: true,
      reason: "direct-rd-target"
    };
  }

  if (standaloneSignals.length > 0) {
    return {
      ...evidence,
      eligible: false,
      reason: "standalone-video-with-rd-link"
    };
  }

  if (triggerVisible && PRIMARY_ACTION_KINDS.has(linkKind)) {
    return {
      ...evidence,
      eligible: true,
      reason: "visible-primary-rd-action"
    };
  }

  return {
    ...evidence,
    eligible: false,
    reason: triggerVisible
      ? "secondary-rd-link-without-mix-marker"
      : "hidden-rd-link-without-mix-marker"
  };
}

export function getBlockEligibility(
  link,
  targetElement,
  { assumeTriggerVisible = false } = {}
) {
  const primaryLink = getPrimaryCardLink(targetElement);
  const linkKind = getCardLinkKind(link, primaryLink);
  const triggerVisible = assumeTriggerVisible || isVisibleBox(link);
  const directTarget = link === targetElement && findEndScreenSuggestion(link) === link;
  const explicitSignals = collectExplicitMixSignals(targetElement);
  const standaloneSignals = directTarget || explicitSignals.length > 0
    ? []
    : collectStandaloneVideoSignals(targetElement, link, primaryLink);

  return evaluateBlockEligibility({
    directTarget,
    explicitSignals,
    standaloneSignals,
    linkKind,
    triggerVisible
  });
}
