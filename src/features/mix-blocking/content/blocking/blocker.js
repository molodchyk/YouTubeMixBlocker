// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { sendRuntimeMessage } from "../../../../platform/chrome/runtime.js";
import { STRICT_BLOCKING_RULES } from "../../../blocking-settings/core/model.js";
import { getMixKey, isMixUrl } from "../../core/mixUrl.js";
import {
  createBlockDecisionRecord,
  createUnresolvedCandidate
} from "../decisionRecord.js";
import {
  getBlockedRendererMixKey,
  markRendererBlocked,
  restoreRecycledBlockedRenderers
} from "./state.js";
import {
  getBlockEligibility,
  isPreviouslyHandledMix
} from "./eligibility.js";
import { resolveRemovalTarget } from "../targetResolver.js";
import {
  getLinkSurface,
  hideEndScreenSuggestion,
  isInVideoPreview
} from "../surface.js";

const blockedMixKeys = new Set();
let reportedPlacements = new WeakMap();

export function resetBlockedMixKeys() {
  blockedMixKeys.clear();
  reportedPlacements = new WeakMap();
}

function reportBlocked(surface, event) {
  sendRuntimeMessage({
    type: "mix-blocked",
    surface,
    details: event
  });
}

function applyBlock(target, surface, mixKey, triggerLink, eligibility) {
  const element = target.element;
  const statsKey = `${surface}|${mixKey}`;
  const event = reportedPlacements.get(element) === statsKey
    ? null
    : createBlockDecisionRecord(triggerLink, surface, target, eligibility);
  markRendererBlocked(element, {
    action: target.action,
    mixKey,
    surface,
    triggerLink
  });

  if (surface === "endScreen") {
    hideEndScreenSuggestion(element);
  } else {
    element.hidden = true;
    element.style.setProperty("display", "none", "important");
  }

  const isNewMix = !blockedMixKeys.has(statsKey);
  if (event) {
    event.result = {
      applied: true,
      action: target.action,
      firstReportForPageKey: isNewMix,
      duplicatePlacement: !isNewMix
    };
    blockedMixKeys.add(statsKey);
    reportedPlacements.set(element, statsKey);
    reportBlocked(surface, event);
    console.log(isNewMix ? "Mix removed:" : "Duplicate Mix placement removed:", event);
  }

  return {
    matched: true,
    removed: true,
    alreadyBlocked: false,
    unresolved: false,
    candidate: null,
    reported: Boolean(event),
    countLifetime: isNewMix
  };
}

export function handleMixLink(link, {
  captureCandidate = true,
  rules = STRICT_BLOCKING_RULES
} = {}) {
  const surface = isMixUrl(link.href, window.location.href) && getLinkSurface(link);
  if (!surface || !rules[surface] || isInVideoPreview(link)) {
    return {
      matched: false,
      removed: false,
      alreadyBlocked: false,
      unresolved: false,
      candidate: null
    };
  }

  const target = resolveRemovalTarget(link, surface);
  const mixKey = getMixKey(link.href, window.location.href);

  if (!target) {
    return {
      matched: true,
      removed: false,
      alreadyBlocked: false,
      unresolved: true,
      candidate: captureCandidate
        ? createUnresolvedCandidate(link, surface, "no-known-card")
        : null,
      candidateDropped: !captureCandidate
    };
  }

  const blockedMixKey = getBlockedRendererMixKey(target.element);
  const rendererMarked = target.element.hasAttribute("data-mix-blocked");
  const rendererReported = reportedPlacements.has(target.element);

  if (isPreviouslyHandledMix({
    blockedMixKey,
    currentMixKey: mixKey,
    rendererMarked,
    rendererReported
  })) {
    if (surface === "endScreen") hideEndScreenSuggestion(target.element);

    return {
      matched: true,
      removed: false,
      alreadyBlocked: true,
      unresolved: false,
      candidate: null
    };
  }

  const eligibility = getBlockEligibility(link, target.element, {
    assumeTriggerVisible: rendererMarked &&
      Boolean(blockedMixKey) &&
      blockedMixKey === mixKey
  });
  if (!eligibility.eligible) {
    const standaloneRdLink = eligibility.standaloneSignals.length > 0;
    return {
      matched: true,
      removed: false,
      alreadyBlocked: false,
      unresolved: !standaloneRdLink,
      standaloneRdLink,
      candidate: captureCandidate && !standaloneRdLink
        ? createUnresolvedCandidate(
            link,
            surface,
            eligibility.reason,
            { eligibility, target }
          )
        : null,
      candidateDropped: !captureCandidate && !standaloneRdLink
    };
  }

  return applyBlock(target, surface, mixKey, link, eligibility);
}

export { restoreRecycledBlockedRenderers };
