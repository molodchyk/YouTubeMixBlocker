// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { sendRuntimeMessage } from "../../../../platform/chrome/runtime.js";
import { getMixKey, isMixUrl } from "../../core/mixUrl.js";
import { shouldSoftCollapse } from "../grid/compaction.js";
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
  isWatchPage
} from "../surface.js";

const blockedMixKeys = new Set();
let reportedBlockedElements = new WeakSet();

export function resetBlockedMixKeys() {
  blockedMixKeys.clear();
  reportedBlockedElements = new WeakSet();
}

function reportBlocked(surface, event) {
  sendRuntimeMessage({
    type: "mix-blocked",
    surface,
    details: event
  });
}

function applyBlock(target, event, surface, mixKey, triggerLink) {
  const element = target.element;
  markRendererBlocked(element, {
    action: target.action,
    mixKey,
    triggerLink
  });

  const statsKey = `${surface}|${mixKey}`;
  const isNewMix = !blockedMixKeys.has(statsKey);

  if (surface === "endScreen") {
    hideEndScreenSuggestion(element);
  } else if (shouldSoftCollapse(element)) {
    element.hidden = true;
    element.style.setProperty("display", "none", "important");
  } else {
    element.remove();
  }

  event.result = {
    applied: true,
    action: target.action,
    firstReportForPageKey: isNewMix,
    duplicatePlacement: !isNewMix
  };

  if (isNewMix) blockedMixKeys.add(statsKey);
  reportedBlockedElements.add(element);
  reportBlocked(surface, event);

  console.log(isNewMix ? "Mix removed:" : "Duplicate Mix placement removed:", event);

  return {
    matched: true,
    removed: true,
    alreadyBlocked: false,
    unresolved: false,
    candidate: null,
    reported: true,
    countLifetime: isNewMix
  };
}

export function handleMixLink(link, { captureCandidate = true } = {}) {
  if (!isMixUrl(link.href, window.location.href)) {
    return {
      matched: false,
      removed: false,
      alreadyBlocked: false,
      unresolved: false,
      candidate: null
    };
  }

  const surface = getLinkSurface(link);
  const target = resolveRemovalTarget(link, surface, !isWatchPage());
  const mixKey = getMixKey(link.href, window.location.href);

  if (!target) {
    const reason = isWatchPage()
      ? "watch-page-no-renderer"
      : "no-removal-target";

    return {
      matched: true,
      removed: false,
      alreadyBlocked: false,
      unresolved: true,
      candidate: captureCandidate
        ? createUnresolvedCandidate(link, surface, reason)
        : null,
      candidateDropped: !captureCandidate
    };
  }

  const blockedMixKey = getBlockedRendererMixKey(target.element);
  const rendererMarked = target.element.hasAttribute("data-mix-blocked");
  const rendererReported = reportedBlockedElements.has(target.element);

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
    return {
      matched: true,
      removed: false,
      alreadyBlocked: false,
      unresolved: true,
      candidate: captureCandidate
        ? createUnresolvedCandidate(
            link,
            surface,
            eligibility.reason,
            { eligibility, target }
          )
        : null,
      candidateDropped: !captureCandidate
    };
  }

  const event = createBlockDecisionRecord(
    link,
    surface,
    target,
    eligibility
  );

  return applyBlock(target, event, surface, mixKey, link);
}

export { restoreRecycledBlockedRenderers };
