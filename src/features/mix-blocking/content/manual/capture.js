// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { getDiagnosticPage } from "../../../diagnostics/content/index.js";
import {
  getCompactDomPath,
  getElementVisibility
} from "../../../../platform/dom/elementState.js";
import {
  compareManualCandidates,
  createManualCandidateFingerprint
} from "../../core/manualCandidate.js";
import { createCardSnapshot } from "../evidence.js";
import {
  analyzeManualCard,
  MANUAL_CARD_SELECTOR,
  MANUAL_SIGNAL_SELECTOR
} from "./analysis.js";
import {
  findEndScreenSuggestion,
  getCurrentSurface,
  isInPlaybackQueue,
  isInVideoPreview
} from "../surface.js";
import { findPotentialCard } from "../targetResolver.js";

const MAX_CAPTURED_CANDIDATES = 20;
const MAX_FULL_CANDIDATES = 4;
const MAX_CAPTURE_BYTES = 160000;
const VIEWPORT_MARGIN = 96;

function isInViewport(rect) {
  return rect.bottom >= -VIEWPORT_MARGIN &&
    rect.right >= -VIEWPORT_MARGIN &&
    rect.top <= window.innerHeight + VIEWPORT_MARGIN &&
    rect.left <= window.innerWidth + VIEWPORT_MARGIN;
}

function getViewportDistance(rect) {
  const centerX = rect.left + (rect.width / 2);
  const centerY = rect.top + (rect.height / 2);
  const viewportX = window.innerWidth / 2;
  const viewportY = window.innerHeight / 2;

  return Math.round(Math.hypot(centerX - viewportX, centerY - viewportY));
}

function intersectsViewport(rect) {
  return rect.bottom >= 0 &&
    rect.right >= 0 &&
    rect.top <= window.innerHeight &&
    rect.left <= window.innerWidth;
}

function collectVisibleCards() {
  const sources = [
    ...document.querySelectorAll(MANUAL_CARD_SELECTOR),
    ...document.querySelectorAll(MANUAL_SIGNAL_SELECTOR)
  ];
  const cards = new Set();
  const records = [];

  sources.forEach(source => {
    if (isInVideoPreview(source) || isInPlaybackQueue(source)) return;
    const card = findPotentialCard(source) ||
      (source.matches?.(MANUAL_CARD_SELECTOR) ? source : null);
    if (
      !card ||
      cards.has(card) ||
      card.closest?.("[data-mix-blocked=\"true\"]")
    ) {
      return;
    }

    cards.add(card);
    const visibility = getElementVisibility(card);
    const rect = card.getBoundingClientRect();
    if (!visibility?.visible || !isInViewport(rect)) return;

    records.push({
      card,
      analysis: analyzeManualCard(card),
      intersectsViewport: intersectsViewport(rect),
      viewportDistance: getViewportDistance(rect),
      rect: {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height)
      }
    });
  });

  return {
    rendererMatches: sources.length,
    uniqueCards: cards.size,
    records: records.sort(compareManualCandidates)
  };
}

function compactCardSnapshot(card) {
  if (!card) return card;

  const links = Array.isArray(card.links) ? card.links : [];
  const structureNodes = Array.isArray(card.structure?.nodes)
    ? card.structure.nodes.slice(0, 12)
    : [];
  return {
    ...card,
    text: String(card.text || "").slice(0, 400),
    links: links.slice(0, 4),
    linksTruncated: Boolean(card.linksTruncated || links.length > 4),
    structure: card.structure
      ? {
          format: card.structure.format,
          capturedNodes: card.structure.capturedNodes,
          nodes: structureNodes,
          truncated: true,
          evidenceCompacted: true
        }
      : null
  };
}

function createCandidate(record, index, requestId, page) {
  let card = createCardSnapshot(record.card, null, {
    maxLinks: 8,
    maxNodes: 40,
    maxDepth: 6
  });
  let evidenceCompacted = false;
  const surface = findEndScreenSuggestion(record.card)
    ? "endScreen"
    : getCurrentSurface();
  const placementKey = getCompactDomPath(record.card, null, 10);
  const contentFingerprint = createManualCandidateFingerprint(
    card,
    surface,
    window.location.href
  );

  if (index >= MAX_FULL_CANDIDATES) {
    card = compactCardSnapshot(card);
    evidenceCompacted = true;
  }

  return {
    fingerprint: createManualCandidateFingerprint(
      card,
      surface,
      window.location.href,
      placementKey
    ),
    contentFingerprint,
    placementKey,
    captureRequestId: requestId,
    outcome: record.analysis.likely
      ? "manual-likely-missed-mix"
      : "manual-visible-card-context",
    observedAt: new Date().toISOString(),
    surface,
    confidence: record.analysis.confidence,
    score: record.analysis.score,
    evidence: [
      record.intersectsViewport
        ? "manual-capture:intersects-viewport"
        : "manual-capture:within-96px-margin",
      ...record.analysis.evidence
    ],
    matchedSignals: record.analysis.matchedSignals,
    evidenceCompacted,
    viewportDistance: record.viewportDistance,
    card,
    page
  };
}

function encodedBytes(value) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

function settleEncodedBytes(result) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const bytes = encodedBytes(result);
    if (result.summary.encodedBytes === bytes) return bytes;
    result.summary.encodedBytes = bytes;
  }
  return encodedBytes(result);
}

export function fitCaptureBudget(result) {
  while (settleEncodedBytes(result) > MAX_CAPTURE_BYTES) {
    const full = [...result.candidates]
      .reverse()
      .find(candidate => (
        !candidate.evidenceCompacted &&
        Array.isArray(candidate.card?.structure?.nodes)
      ));

    if (full) {
      full.card = compactCardSnapshot(full.card);
      full.evidenceCompacted = true;
      result.summary.evidenceCompacted += 1;
      continue;
    }

    if (result.candidates.length === 0) break;
    result.candidates.pop();
    result.summary.candidatesOmitted += 1;
  }

  result.summary.candidatesCaptured = result.candidates.length;
  result.status = result.candidates.length > 0 ? "captured" : "empty";
  settleEncodedBytes(result);
  return result;
}

export function captureManualMissedMix({ requestId, pageSessionId }) {
  const capturedAt = new Date().toISOString();
  const page = getDiagnosticPage();
  const collected = collectVisibleCards();
  const selected = collected.records.slice(0, MAX_CAPTURED_CANDIDATES);
  const candidates = selected.map((record, index) => (
    createCandidate(record, index, requestId, page)
  ));
  const likelyCandidates = collected.records
    .filter(record => record.analysis.likely)
    .length;
  const result = {
    schemaVersion: 2,
    requestId,
    pageSessionId,
    status: candidates.length > 0 ? "captured" : "empty",
    capturedAt,
    page,
    summary: {
      selectorVersion: 2,
      rendererMatches: collected.rendererMatches,
      uniqueCardsInspected: collected.uniqueCards,
      visibleCardsInspected: collected.records.length,
      likelyCandidates,
      contextCandidates: Math.max(
        0,
        collected.records.length - likelyCandidates
      ),
      candidateLimit: MAX_CAPTURED_CANDIDATES,
      candidatesCaptured: candidates.length,
      candidatesOmitted: Math.max(0, collected.records.length - selected.length),
      evidenceCompacted: Math.max(
        0,
        candidates.length - MAX_FULL_CANDIDATES
      ),
      encodedBytes: 0
    },
    candidates
  };

  return fitCaptureBudget(result);
}
