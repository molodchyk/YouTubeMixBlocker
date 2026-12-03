// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  createCardSnapshot,
  getLinkSnapshot,
  getPrimaryCardLink
} from "./evidence.js";
import {
  getDiagnosticEventMeta,
  getDiagnosticPage
} from "../../diagnostics/content/index.js";
import {
  getAncestorContext,
  getElementIdentity,
  getGeneralPositionInfo,
  getTextSummary
} from "../../../platform/dom/elementState.js";
import { getMixUrlDetails } from "../core/mixUrl.js";
import { getEndScreenPositionInfo } from "./surface.js";

const BLOCK_RULE_VERSION = 5;

export function createBlockDecisionRecord(
  link,
  surface,
  target,
  eligibility = null
) {
  const details = getMixUrlDetails(link.href, window.location.href);
  const label = getTextSummary(
    link.getAttribute("aria-label") ||
    link.textContent
  );
  const position = surface === "endScreen"
    ? getEndScreenPositionInfo(link)
    : getGeneralPositionInfo(target.element);
  const card = createCardSnapshot(target.element, link);
  const triggerLink = getLinkSnapshot(
    link,
    target.element,
    getPrimaryCardLink(target.element),
    link
  );
  const signals = ["url:list=RD"];

  if (details.startRadio) signals.push("url:start_radio=1");
  if (surface === "endScreen") signals.push("surface:player-videowall");
  if (position) signals.push(`slot:${surface}:${position.slot}/${position.totalSlots}`);
  if (link.getAttribute("data-is-mix") === "true") {
    signals.push("attribute:data-is-mix");
  }
  if (/^mix$/i.test(label)) signals.push("label:mix");
  if (card?.badges.some(badge => /\bmix\b/i.test(badge))) {
    signals.push("card:mix-badge");
  }
  eligibility?.explicitSignals?.forEach(signal => {
    if (!signals.includes(signal)) signals.push(signal);
  });

  signals.push(`candidate:${triggerLink.relationToCard}`);
  if (eligibility) {
    signals.push(`candidate-kind:${eligibility.linkKind}`);
    signals.push(`candidate-visible:${eligibility.triggerVisible}`);
    signals.push(`eligibility:${eligibility.reason}`);
  }
  signals.push(`target:${target.resolution}`);

  return {
    ...getDiagnosticEventMeta("card-blocked"),
    surface,
    signals,
    pageUrl: window.location.href,
    pageTitle: document.title,
    videoId: details.videoId,
    listId: details.listId,
    position,
    label: card?.title || label,
    url: link.href,
    triggerLink,
    card,
    decision: {
      rule: "rd-playlist-url",
      ruleVersion: BLOCK_RULE_VERSION,
      targetResolution: target.resolution,
      target: getElementIdentity(target.element),
      action: target.action,
      eligibility
    }
  };
}

export function createUnresolvedCandidate(
  link,
  surface,
  reason,
  { eligibility = null, target = null } = {}
) {
  const details = getMixUrlDetails(link.href, window.location.href);
  const card = target?.element
    ? createCardSnapshot(target.element, link, {
        maxDepth: 4,
        maxLinks: 8,
        maxNodes: 24
      })
    : null;
  const triggerLink = getLinkSnapshot(
    link,
    target?.element || null,
    target?.element ? getPrimaryCardLink(target.element) : null,
    link
  );

  return {
    fingerprint: [
      "unresolved",
      surface,
      details.videoId,
      details.listId,
      reason,
      triggerLink.domPath
    ].join(":").slice(0, 1000),
    outcome: "unresolved-rd-link",
    reason,
    observedAt: new Date().toISOString(),
    surface,
    page: getDiagnosticPage(),
    triggerLink,
    card,
    eligibility,
    decision: target
      ? {
          rule: "rd-playlist-url",
          ruleVersion: BLOCK_RULE_VERSION,
          targetResolution: target.resolution,
          target: getElementIdentity(target.element),
          action: "not-applied"
        }
      : null,
    evidence: [
      "url:list=RD",
      ...(details.startRadio ? ["url:start_radio=1"] : []),
      ...(eligibility?.explicitSignals || []),
      ...(eligibility
        ? [
            `candidate:${eligibility.linkKind}`,
            `candidate-visible:${eligibility.triggerVisible}`,
            `eligibility:${eligibility.reason}`
          ]
        : [])
    ],
    ancestors: getAncestorContext(link)
  };
}
