// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  createStructuralSnapshot,
  getAncestorContext,
  getCompactDomPath,
  getElementIdentity,
  getElementVisibility,
  getFirstText,
  getGeneralPositionInfo,
  getTextSummary
} from "../../../platform/dom/elementState.js";
import { getMixUrlDetails } from "../core/mixUrl.js";

export const TITLE_CARD_LINK_SELECTOR = [
  "a#video-title-link[href]",
  "a#video-title[href]",
  ".media-item-metadata > a[href]",
  ".compact-media-item-metadata > a[href]",
  "h3 a[href]",
  "a.ytLockupMetadataViewModelTitle[href]",
  "a.yt-lockup-metadata-view-model__title[href]"
].join(", ");

export const THUMBNAIL_CARD_LINK_SELECTOR = [
  "a#thumbnail[href]",
  "a.media-item-thumbnail-container[href]",
  "a.compact-media-item-image[href]",
  "a.ytLockupViewModelContentImage[href]",
  "a.yt-lockup-view-model__content-image[href]"
].join(", ");

export function getPrimaryCardLink(card) {
  if (card?.matches?.("a[href]")) return card;

  for (const selector of [
    TITLE_CARD_LINK_SELECTOR,
    THUMBNAIL_CARD_LINK_SELECTOR,
    "a[href*=\"/watch?v=\"]"
  ]) {
    const link = card?.querySelector(selector);
    if (link) return link;
  }
  return null;
}

export function getCardLinkKind(link, primaryLink) {
  if (!link) return "unknown";
  if (link === primaryLink) return "primary";
  if (link.matches?.(TITLE_CARD_LINK_SELECTOR)) return "title";
  if (link.matches?.(THUMBNAIL_CARD_LINK_SELECTOR)) return "thumbnail";
  return "secondary";
}

export function getCandidateRole(link, card, primaryLink, triggerLink) {
  if (!link || !card) return "unknown";
  if (link === triggerLink && link === primaryLink) return "selected-primary";

  const kind = getCardLinkKind(link, primaryLink);
  if (link === triggerLink) {
    return ["title", "thumbnail"].includes(kind)
      ? kind
      : "selected-secondary";
  }
  if (kind === "primary") return "primary-fallback";
  if (kind !== "unknown") return kind;

  return "secondary";
}

export function getLinkSnapshot(link, card, primaryLink, triggerLink = null) {
  const details = getMixUrlDetails(link.href, window.location.href);

  return {
    ...getElementIdentity(link),
    url: String(link.href || "").slice(0, 1000),
    text: getTextSummary(link.textContent),
    ariaLabel: getTextSummary(link.getAttribute("aria-label")),
    title: getTextSummary(link.getAttribute("title")),
    ...details,
    relationToCard: getCandidateRole(link, card, primaryLink, triggerLink),
    visibility: getElementVisibility(link),
    position: getGeneralPositionInfo(link),
    domPath: getCompactDomPath(link, card)
  };
}

function getCardBadges(card) {
  const badges = [];
  const selector = [
    "ytd-badge-supported-renderer",
    ".radioBottomOverlayText",
    ".badge-shape-wiz__text",
    ".ytBadgeShapeText",
    "[class*=\"BadgeShapeText\"]",
    "yt-thumbnail-overlay-bottom-panel-renderer",
    "ytd-thumbnail-overlay-bottom-panel-renderer",
    "ytd-thumbnail-overlay-side-panel-renderer",
    "[class*=\"listlabel\"]"
  ].join(", ");

  card?.querySelectorAll(selector).forEach(element => {
    const text = getTextSummary(
      element.getAttribute("aria-label") ||
      element.getAttribute("title") ||
      element.textContent
    );

    if (text && !badges.includes(text) && badges.length < 12) {
      badges.push(text);
    }
  });

  return badges;
}

export function createCardSnapshot(card, triggerLink, options = {}) {
  if (!card) return null;

  const maxLinks = Math.max(1, Number(options.maxLinks) || 16);
  const maxNodes = Math.max(1, Number(options.maxNodes) || 80);
  const maxDepth = Math.max(1, Number(options.maxDepth) || 6);
  const primaryLink = getPrimaryCardLink(card);
  const links = [
    ...(card.matches?.("a[href]") ? [card] : []),
    ...card.querySelectorAll("a[href]")
  ];
  const primaryDetails = primaryLink
    ? getMixUrlDetails(primaryLink.href, window.location.href)
    : {};

  return {
    identity: getElementIdentity(card),
    visibility: getElementVisibility(card),
    position: getGeneralPositionInfo(card),
    title: getFirstText(card, [
      "#video-title",
      "#video-title-link",
      ".media-item-headline",
      ".compact-media-item-headline",
      "h3",
      ".yt-lockup-metadata-view-model__title",
      "[class*=\"title\"]"
    ]),
    channel: getFirstText(card, [
      "ytd-channel-name",
      ".ytmBadgeAndBylineRendererItemByline",
      "#channel-name",
      ".ytd-channel-name",
      ".yt-content-metadata-view-model__metadata-row",
      "[class*=\"byline\"]"
    ]),
    primaryLink: primaryLink
      ? getLinkSnapshot(primaryLink, card, primaryLink)
      : null,
    primaryVideoId: primaryDetails.videoId || "",
    badges: getCardBadges(card),
    text: getTextSummary(card.textContent),
    links: links.slice(0, maxLinks).map(link => (
      getLinkSnapshot(link, card, primaryLink, triggerLink)
    )),
    linksTotal: links.length,
    linksTruncated: links.length > maxLinks,
    triggerLinkIndex: links.indexOf(triggerLink),
    ancestors: getAncestorContext(card),
    structure: createStructuralSnapshot(card, maxNodes, maxDepth)
  };
}
