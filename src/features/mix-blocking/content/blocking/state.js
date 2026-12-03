// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { getMixKey, isMixUrl } from "../../core/mixUrl.js";
import { getBlockEligibility } from "./eligibility.js";

const BLOCKED_SELECTOR = "[data-mix-blocked=\"true\"]";
const originalStates = new WeakMap();
const END_SCREEN_ACTION = "hide-end-screen-suggestion";
const SOFT_COLLAPSE_ACTION = "soft-collapse-renderer";

function getAttributeState(element, name) {
  return {
    present: element.hasAttribute(name),
    value: element.getAttribute(name) || ""
  };
}

function getStyleState(element, name) {
  return {
    value: element.style.getPropertyValue(name),
    priority: element.style.getPropertyPriority(name)
  };
}

function getLinks(element) {
  return [
    ...(element?.matches?.("a[href]") ? [element] : []),
    ...Array.from(element?.querySelectorAll?.("a[href]") || [])
  ];
}

function rememberOriginalState(element, triggerLink) {
  if (originalStates.has(element)) return;

  originalStates.set(element, {
    hidden: Boolean(element.hidden),
    attributes: {
      ariaHidden: getAttributeState(element, "aria-hidden"),
      href: getAttributeState(element, "href"),
      target: getAttributeState(element, "target")
    },
    styles: {
      display: getStyleState(element, "display"),
      pointerEvents: getStyleState(element, "pointer-events"),
      visibility: getStyleState(element, "visibility")
    },
    triggerLink
  });
}

function withSoftBlockTemporarilyDisabled(element, callback) {
  const state = originalStates.get(element);
  const currentHidden = Boolean(element.hidden);
  const currentDisplay = getStyleState(element, "display");

  element.hidden = state?.hidden || false;
  if (state?.styles?.display?.value) {
    element.style.setProperty(
      "display",
      state.styles.display.value,
      state.styles.display.priority || ""
    );
  } else {
    element.style.removeProperty("display");
  }

  try {
    return callback();
  } finally {
    element.hidden = currentHidden;
    if (currentDisplay.value) {
      element.style.setProperty(
        "display",
        currentDisplay.value,
        currentDisplay.priority || ""
      );
    } else {
      element.style.removeProperty("display");
    }
  }
}

export function markRendererBlocked(element, {
  action,
  mixKey,
  surface,
  triggerLink
}) {
  rememberOriginalState(element, triggerLink);
  const state = originalStates.get(element);

  state.surface = surface;
  state.triggerLink = triggerLink;
  element.setAttribute("data-mix-blocked", "true");
  element.setAttribute("data-ymb-block-action", action);
  element.setAttribute("data-ymb-mix-key", String(mixKey || "").slice(0, 300));
}

export function getBlockedRendererMixKey(element) {
  return String(element?.getAttribute?.("data-ymb-mix-key") || "");
}

function shouldRestoreSoftRenderer(element, baseUrl) {
  if (element.getAttribute("data-ymb-block-action") !== SOFT_COLLAPSE_ACTION) {
    return false;
  }

  const blockedMixKey = getBlockedRendererMixKey(element);
  const eligibleMixKeys = withSoftBlockTemporarilyDisabled(
    element,
    () => getLinks(element)
      .filter(link => isMixUrl(link.href, baseUrl))
      .filter(link => getBlockEligibility(link, element).eligible)
      .map(link => getMixKey(link.href, baseUrl))
  );

  return !eligibleMixKeys.includes(blockedMixKey);
}

function shouldRestoreEndScreenSuggestion(element, baseUrl) {
  if (element.getAttribute("data-ymb-block-action") !== END_SCREEN_ACTION) {
    return false;
  }

  const href = element.getAttribute("href");
  return Boolean(href) && !isMixUrl(href, baseUrl);
}

function restoreAttributeIfUnchanged(element, name, appliedValue, original) {
  const currentPresent = element.hasAttribute(name);
  const currentValue = element.getAttribute(name) || "";
  const stillApplied = appliedValue === null
    ? !currentPresent
    : currentPresent && currentValue === appliedValue;

  if (!stillApplied || !original) return;
  if (original.present) element.setAttribute(name, original.value);
  else element.removeAttribute(name);
}

function restoreStyleIfUnchanged(
  element,
  name,
  appliedValue,
  appliedPriority,
  original
) {
  if (!original) return;
  if (
    element.style.getPropertyValue(name) !== appliedValue ||
    element.style.getPropertyPriority(name) !== appliedPriority
  ) {
    return;
  }

  if (original.value) {
    element.style.setProperty(name, original.value, original.priority || "");
  } else {
    element.style.removeProperty(name);
  }
}

function restoreRenderer(element) {
  const state = originalStates.get(element);
  const action = element.getAttribute("data-ymb-block-action");

  if (element.hidden) element.hidden = state?.hidden || false;
  restoreStyleIfUnchanged(
    element,
    "display",
    "none",
    "important",
    state?.styles?.display
  );
  if (action === END_SCREEN_ACTION) {
    restoreStyleIfUnchanged(
      element,
      "visibility",
      "hidden",
      "important",
      state?.styles?.visibility
    );
    restoreStyleIfUnchanged(
      element,
      "pointer-events",
      "none",
      "important",
      state?.styles?.pointerEvents
    );
    restoreAttributeIfUnchanged(
      element,
      "aria-hidden",
      "true",
      state?.attributes?.ariaHidden
    );
    restoreAttributeIfUnchanged(
      element,
      "href",
      null,
      state?.attributes?.href
    );
    restoreAttributeIfUnchanged(
      element,
      "target",
      null,
      state?.attributes?.target
    );
  }
  element.removeAttribute("data-mix-blocked");
  element.removeAttribute("data-ymb-block-action");
  element.removeAttribute("data-ymb-mix-key");
  originalStates.delete(element);
}

export function restoreRecycledBlockedRenderers(
  roots,
  baseUrl = window.location.href,
  rules
) {
  const blocked = new Set();

  roots.forEach(root => {
    if (root.matches?.(BLOCKED_SELECTOR)) blocked.add(root);
    root.querySelectorAll?.(BLOCKED_SELECTOR).forEach(element => {
      blocked.add(element);
    });
  });

  let restored = 0;
  blocked.forEach(element => {
    const surface = originalStates.get(element)?.surface;
    if (
      rules?.[surface] !== false &&
      !shouldRestoreSoftRenderer(element, baseUrl) &&
      !shouldRestoreEndScreenSuggestion(element, baseUrl)
    ) {
      return;
    }
    restoreRenderer(element);
    restored += 1;
  });
  return restored;
}
