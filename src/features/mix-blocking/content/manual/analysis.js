// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  getCompactDomPath,
  getElementIdentity,
  getTextSummary
} from "../../../../platform/dom/elementState.js";
import { analyzeManualCandidate } from "../../core/manualCandidate.js";
import { isMixUrl } from "../../core/mixUrl.js";
import { collectStandaloneVideoSignals, RD_MARKER_SELECTOR } from "../blocking/eligibility.js";
import { findEndScreenSuggestion } from "../surface.js";

export const MANUAL_CARD_SELECTOR = [
  "ytd-rich-item-renderer",
  "yt-lockup-view-model",
  "ytd-radio-renderer",
  "ytd-compact-radio-renderer",
  "ytd-video-renderer",
  "ytd-compact-video-renderer",
  "ytd-grid-video-renderer",
  "ytd-playlist-renderer",
  "ytd-compact-playlist-renderer",
  "a.ytp-modern-videowall-still",
  "a.ytp-videowall-still"
].join(", ");

export const MANUAL_SIGNAL_SELECTOR = [
  "a[href*=\"list=RD\"]",
  "[data-is-mix=\"true\"]",
  "[list-type=\"mix\" i]",
  "yt-collection-thumbnail-view-model",
  "yt-collections-stack",
  ".ytLockupViewModelCollectionStack2",
  "[class*=\"content-id-RD\"]",
  "[class*=\"listlabel-mix\"]",
  ".ytp-modern-videowall-still-listlabel-mix",
  ".ytp-videowall-still-listlabel-mix",
  "yt-thumbnail-overlay-bottom-panel-renderer",
  "ytd-thumbnail-overlay-bottom-panel-renderer",
  "ytd-thumbnail-overlay-side-panel-renderer"
].join(", ");

const COLLECTION_SELECTOR = [
  "yt-collection-thumbnail-view-model",
  "yt-collections-stack",
  ".ytLockupViewModelCollectionStack2",
  "[class*=\"CollectionStack\"]"
].join(", ");

const MIX_OVERLAY_SELECTOR = [
  "[data-is-mix=\"true\"]",
  "[list-type=\"mix\" i]",
  "[class*=\"listlabel-mix\"]",
  ".ytp-modern-videowall-still-listlabel-mix",
  ".ytp-videowall-still-listlabel-mix"
].join(", ");

const SYSTEM_MIX_LABEL_SELECTOR = [
  "yt-collections-stack",
  "[class*=\"listlabel\"]",
  ".ytBadgeShapeText",
  "[class*=\"BadgeShapeText\"]",
  "yt-thumbnail-overlay-bottom-panel-renderer",
  "ytd-thumbnail-overlay-bottom-panel-renderer",
  "ytd-thumbnail-overlay-side-panel-renderer"
].join(", ");

function matchesOrContains(element, selector) {
  return Boolean(
    element?.matches?.(selector) ||
    element?.querySelector?.(selector)
  );
}

function getCardLinks(card) {
  return [
    ...(card.matches?.("a[href]") ? [card] : []),
    ...card.querySelectorAll("a[href]")
  ];
}

function getAccessibleText(card) {
  const values = [];
  const elements = [
    card,
    ...Array.from(card.querySelectorAll(
      "[aria-label], [title], [data-is-mix], [list-type]"
    )).slice(0, 40)
  ];

  elements.forEach(element => {
    for (const name of ["aria-label", "title", "data-is-mix", "list-type"]) {
      const value = getTextSummary(element.getAttribute?.(name));
      if (value && !values.includes(value)) values.push(value);
    }
  });
  return values.join(" ").slice(0, 1200);
}

function getSystemMixLabelElement(card) {
  const elements = [
    ...(card.matches?.(SYSTEM_MIX_LABEL_SELECTOR) ? [card] : []),
    ...card.querySelectorAll(SYSTEM_MIX_LABEL_SELECTOR)
  ];

  return elements.find(element => {
    const text = getTextSummary(
      element.getAttribute?.("aria-label") ||
      element.getAttribute?.("title") ||
      element.textContent
    );
    return /^(?:my\s+)?mix(?:\s*(?:[-–—:·|]|\d).*)?$/i.test(text);
  }) || null;
}

function getListId(value) {
  try {
    return new URL(value, window.location.href).searchParams.get("list") || "";
  } catch (_error) {
    return "";
  }
}

function createMatchedSignal(kind, element, card) {
  return {
    kind,
    identity: getElementIdentity(element),
    text: getTextSummary(
      element?.getAttribute?.("aria-label") ||
      element?.getAttribute?.("title") ||
      element?.textContent
    ),
    url: String(element?.href || "").slice(0, 1000),
    domPath: getCompactDomPath(element, card)
  };
}

function findMatch(card, selector) {
  return card.matches?.(selector) ? card : card.querySelector(selector);
}

function collectMatchedSignals(card, radioLink, systemLabel) {
  const definitions = [
    ["url:list=RD", radioLink],
    ["dom:content-id-RD", findMatch(card, RD_MARKER_SELECTOR)],
    ["attribute:data-is-mix", findMatch(card, "[data-is-mix=\"true\"]")],
    ["attribute:list-type=mix", findMatch(card, "[list-type=\"mix\" i]")],
    ["renderer:radio", card.matches?.("ytd-radio-renderer, ytd-compact-radio-renderer")
      ? card
      : card.querySelector("ytd-radio-renderer, ytd-compact-radio-renderer")],
    ["label:system-mix", systemLabel],
    ["renderer:collection", findMatch(card, COLLECTION_SELECTOR)]
  ];

  return definitions
    .filter(([, element]) => Boolean(element))
    .slice(0, 12)
    .map(([kind, element]) => createMatchedSignal(kind, element, card));
}

export function analyzeManualCard(card) {
  const links = getCardLinks(card);
  const radioLink = links.find(link => isMixUrl(link.href, window.location.href));
  const standaloneSignals = radioLink && !findEndScreenSuggestion(card)
    ? collectStandaloneVideoSignals(card, radioLink)
    : [];
  const cardText = getTextSummary(card.textContent, 1200);
  const accessibleText = getAccessibleText(card);
  const identityText = `${card.tagName || ""} ${card.className || ""}`;
  const systemMixLabel = getSystemMixLabelElement(card);
  const listIds = links.map(link => getListId(link.href)).filter(Boolean);
  const analysis = analyzeManualCandidate({
    hasMixUrl: Boolean(radioLink),
    hasStandaloneVideoEvidence: standaloneSignals.length > 0,
    hasRdMarker: matchesOrContains(card, RD_MARKER_SELECTOR),
    hasDataMix: matchesOrContains(card, "[data-is-mix=\"true\"]"),
    hasMixListType: matchesOrContains(card, "[list-type=\"mix\" i]"),
    hasRadioRenderer: /radio-renderer/i.test(identityText) ||
      matchesOrContains(card, "ytd-radio-renderer, ytd-compact-radio-renderer"),
    hasMixOverlay: matchesOrContains(card, MIX_OVERLAY_SELECTOR),
    hasExactSystemMixLabel: Boolean(systemMixLabel),
    hasMixText: /\bmix\b/i.test(`${cardText} ${accessibleText}`),
    hasCollectionMarker: matchesOrContains(card, COLLECTION_SELECTOR),
    hasPlaylistMarker: /playlist-renderer/i.test(identityText),
    hasNonRdPlaylistUrl: listIds.some(listId => !listId.startsWith("RD"))
  });

  return {
    ...analysis,
    evidence: [...analysis.evidence, ...standaloneSignals],
    matchedSignals: collectMatchedSignals(card, radioLink, systemMixLabel)
  };
}
