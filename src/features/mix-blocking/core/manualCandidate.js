// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { isMixListId } from "./mixUrl.js";

const LIKELY_SCORE = 45;

export function analyzeManualCandidate(input = {}) {
  const evidence = [];
  let score = 0;

  function add(condition, weight, label) {
    if (!condition) return;
    score += weight;
    evidence.push(label);
  }

  add(input.hasMixUrl, input.hasStandaloneVideoEvidence ? 0 : 100, "url:list=RD");
  add(input.hasRdMarker, 80, "dom:content-id-RD");
  add(input.hasDataMix, 75, "attribute:data-is-mix");
  add(input.hasMixListType, 75, "attribute:list-type=mix");
  add(input.hasRadioRenderer, 70, "renderer:radio");
  add(input.hasMixOverlay, 65, "overlay:mix");
  add(input.hasExactSystemMixLabel, 60, "label:system-mix");
  add(input.hasMixText, 25, "text:mix-word");
  add(input.hasCollectionMarker, 18, "renderer:collection");
  add(input.hasPlaylistMarker, 0, "renderer:playlist-context");
  add(input.hasNonRdPlaylistUrl, 0, "url:list=non-RD-context");

  const hasAuthoritativeSignal = Boolean(
    (input.hasMixUrl && !input.hasStandaloneVideoEvidence) ||
    input.hasRdMarker ||
    input.hasDataMix ||
    input.hasMixListType ||
    input.hasRadioRenderer ||
    input.hasMixOverlay ||
    input.hasExactSystemMixLabel
  );
  if (input.hasNonRdPlaylistUrl && !hasAuthoritativeSignal) {
    score = Math.min(score, LIKELY_SCORE - 1);
  }

  return {
    score,
    evidence,
    likely: score >= LIKELY_SCORE,
    confidence: score >= 90
      ? "definite"
      : score >= LIKELY_SCORE ? "probable" : "context"
  };
}

export function compareManualCandidates(left, right) {
  if (left.analysis.score !== right.analysis.score) {
    return right.analysis.score - left.analysis.score;
  }
  if (left.viewportDistance !== right.viewportDistance) {
    return left.viewportDistance - right.viewportDistance;
  }
  if (left.rect.y !== right.rect.y) return left.rect.y - right.rect.y;
  return left.rect.x - right.rect.x;
}

function canonicalizeUrl(value, baseUrl) {
  if (!value) return "";

  try {
    const url = new URL(value, baseUrl);
    const videoId = url.searchParams.get("v") || "";
    const listId = url.searchParams.get("list") || "";
    const query = [
      ...(videoId ? [`v=${videoId}`] : []),
      ...(listId ? [`list=${listId}`] : [])
    ].join("&");
    return `${url.pathname}${query ? `?${query}` : ""}`;
  } catch (_error) {
    return String(value).slice(0, 500);
  }
}

function hashPlacementKey(value) {
  let hash = 14695981039346656037n;

  for (const character of String(value || "")) {
    hash ^= BigInt(character.codePointAt(0));
    hash = BigInt.asUintN(64, hash * 1099511628211n);
  }
  return hash.toString(16).padStart(16, "0");
}

export function createManualCandidateFingerprint(
  snapshot,
  surface,
  baseUrl,
  placementKey = ""
) {
  const mixLink = snapshot?.links?.find(link => (
    isMixListId(String(link.listId || ""), link.startRadio)
  ));
  const stableKey = mixLink
    ? `rd:${mixLink.videoId || ""}:${mixLink.listId}`
    : canonicalizeUrl(snapshot?.primaryLink?.url, baseUrl) ||
      [
        snapshot?.identity?.tag,
        snapshot?.identity?.id,
        ...(snapshot?.identity?.classes || []),
        snapshot?.title
      ].filter(Boolean).join(":");

  const contentFingerprint = `manual:${surface}:${stableKey}`;
  if (!placementKey) return contentFingerprint.slice(0, 1000);

  const placementSuffix = `:placement:${hashPlacementKey(placementKey)}`;
  return `${contentFingerprint.slice(0, 1000 - placementSuffix.length)}` +
    placementSuffix;
}
