// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { sendRuntimeMessage } from "../../../../platform/chrome/runtime.js";
import { STRICT_BLOCKING_RULES } from "../../../blocking-settings/core/model.js";
import { getMixKey, getWatchOrPlaylistLink } from "../../core/mixUrl.js";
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
  collectExplicitMixSignals,
  getBlockEligibility,
  isPreviouslyHandledMix
} from "./eligibility.js";
import { MOBILE_VIDEO_RENDERERS } from "../renderers.js";
import { isPlaylistCardAction } from "./playlist.js";
import { resolveRemovalTarget } from "../targetResolver.js";
import {
  getLinkSurface,
  hideEndScreenSuggestion,
  isInPlaybackQueue,
  isInVideoPreview
} from "../surface.js";

const blockedMixKeys = new Set();
let reportedPlacements = new WeakMap();
const noMatch = Object.freeze({
  matched: false,
  removed: false,
  alreadyBlocked: false,
  unresolved: false,
  candidate: null
});
const standaloneVideo = Object.freeze({ ...noMatch, matched: true, standaloneRdLink: true });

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

function applyBlock(target, surface, mixKey, triggerLink, eligibility, kind = "mix") {
  const element = target.element;
  const statsKey = `${surface}|${mixKey}`;
  const event = kind === "mix" && reportedPlacements.get(element) !== statsKey
    ? createBlockDecisionRecord(triggerLink, surface, target, eligibility)
    : null;
  markRendererBlocked(element, {
    action: target.action,
    mixKey,
    surface,
    triggerLink,
    kind
  });

  if (surface === "endScreen") {
    hideEndScreenSuggestion(element);
  } else {
    element.hidden = true;
    element.style.setProperty("display", "none", "important");
  }

  const isNewMix = Boolean(event && !blockedMixKeys.has(statsKey));
  reportedPlacements.set(element, statsKey);
  if (event) {
    event.result = {
      applied: true,
      action: target.action,
      firstReportForPageKey: isNewMix,
      duplicatePlacement: !isNewMix
    };
    blockedMixKeys.add(statsKey);
    reportBlocked(surface, event);
  }

  return {
    matched: true,
    removed: true,
    alreadyBlocked: false,
    unresolved: false,
    candidate: null,
    playlist: kind === "playlist",
    reported: Boolean(event),
    countLifetime: isNewMix
  };
}

export function handleMixLink(link, {
  captureCandidate = true,
  standaloneVideos,
  rules = STRICT_BLOCKING_RULES
} = {}) {
  const { listId, isMix } = getWatchOrPlaylistLink(link.getAttribute("href"), window.location.href);
  if (!listId || (!isMix && !rules.hidePlaylistCards)) return noMatch;
  const surface = getLinkSurface(link);
  if (!rules[surface] || isInVideoPreview(link) || isInPlaybackQueue(link)) return noMatch;

  const target = resolveRemovalTarget(link, surface);

  if (!target) {
    if (!isMix) return noMatch;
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

  // Mobile search normally has three identical radio actions per song. Its
  // renderer settles the decision without reading layout unless a marker wins.
  if (isMix && standaloneVideos?.has(target.element)) return standaloneVideo;
  if (isMix && target.element.matches?.(MOBILE_VIDEO_RENDERERS) &&
      !collectExplicitMixSignals(target.element).length) {
    standaloneVideos?.add(target.element);
    return standaloneVideo;
  }

  const mixKey = getMixKey(link.href, window.location.href);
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
      candidate: null,
      playlist: !isMix
    };
  }

  if (!isMix) {
    if (surface === "endScreen" || !isPlaylistCardAction(link, target.element)) return noMatch;
    return applyBlock(target, surface, mixKey, link, null, "playlist");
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
