// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export function boundedText(value, limit) {
  return String(value || "").slice(0, limit);
}

function compactIdentity(identity) {
  if (!identity || typeof identity !== "object") return null;

  return {
    tag: boundedText(identity.tag, 80),
    id: boundedText(identity.id, 120),
    classes: Array.isArray(identity.classes)
      ? identity.classes.slice(0, 8).map(value => boundedText(value, 100))
      : [],
    role: boundedText(identity.role, 80)
  };
}

function compactLink(link) {
  if (!link || typeof link !== "object") return null;

  return {
    url: boundedText(link.url, 1000),
    text: boundedText(link.text, 240),
    title: boundedText(link.title, 240),
    ariaLabel: boundedText(link.ariaLabel, 240),
    videoId: boundedText(link.videoId, 160),
    listId: boundedText(link.listId, 240),
    relationToCard: boundedText(link.relationToCard, 80)
  };
}

function compactCard(card) {
  if (!card || typeof card !== "object") return false;
  let changed = false;

  if (card.structure?.nodes) {
    card.structure = {
      format: card.structure.format,
      capturedNodes: card.structure.capturedNodes,
      truncated: true,
      omittedForByteBudget: true
    };
    changed = true;
  }
  if (Array.isArray(card.links) && card.links.length > 4) {
    card.links = card.links.slice(0, 4);
    card.linksTruncated = true;
    card.linksOmittedForByteBudget = true;
    changed = true;
  }
  if (typeof card.text === "string" && card.text.length > 300) {
    card.text = card.text.slice(0, 300);
    card.textTruncatedForByteBudget = true;
    changed = true;
  }

  return changed;
}

function summarizeCard(card) {
  if (!card || typeof card !== "object") return null;

  return {
    identity: compactIdentity(card.identity),
    title: boundedText(card.title, 300),
    channel: boundedText(card.channel, 240),
    primaryLink: compactLink(card.primaryLink),
    linksTotal: Number(card.linksTotal) || 0,
    evidenceOmittedForByteBudget: true
  };
}

export function compactEvent(event) {
  if (!event || typeof event !== "object") return false;
  const changed = compactCard(event.card);

  if (changed) event.evidenceCompactedForByteBudget = true;
  return changed;
}

export function summarizeEvent(event, candidateLimit) {
  if (!event || typeof event !== "object") return null;

  return {
    eventId: boundedText(event.eventId, 240),
    sequence: Number(event.sequence) || 0,
    type: boundedText(event.type, 80),
    observedAt: boundedText(event.observedAt, 40),
    pageSessionId: boundedText(event.pageSessionId, 240),
    surface: boundedText(event.surface, 80),
    listId: boundedText(event.listId, 240),
    videoId: boundedText(event.videoId, 160),
    label: boundedText(event.label, 300),
    url: boundedText(event.url, 1000),
    userAssessment: boundedText(event.userAssessment, 80),
    issue: event.issue
      ? compactIssue(event.issue, candidateLimit)
      : undefined,
    storageSequence: Number(event.storageSequence) || 0,
    evidenceOmittedForByteBudget: true
  };
}

export function compactCandidate(candidate) {
  if (!candidate || typeof candidate !== "object") return false;
  const changed = compactCard(candidate.card);

  if (changed) candidate.evidenceCompactedForByteBudget = true;
  return changed;
}

export function summarizeCandidate(candidate) {
  return {
    fingerprint: boundedText(candidate?.fingerprint, 1000),
    contentFingerprint: boundedText(candidate?.contentFingerprint, 1000),
    placementKey: boundedText(candidate?.placementKey, 1000),
    captureRequestId: boundedText(candidate?.captureRequestId, 240),
    outcome: boundedText(candidate?.outcome, 100),
    reason: boundedText(candidate?.reason, 240),
    observedAt: boundedText(candidate?.observedAt, 40),
    firstSeenAt: boundedText(candidate?.firstSeenAt, 40),
    lastSeenAt: boundedText(candidate?.lastSeenAt, 40),
    seenCount: Number(candidate?.seenCount) || 0,
    surface: boundedText(candidate?.surface, 80),
    confidence: boundedText(candidate?.confidence, 40),
    score: Number(candidate?.score) || 0,
    evidence: Array.isArray(candidate?.evidence)
      ? candidate.evidence.slice(0, 8).map(value => boundedText(value, 160))
      : [],
    card: summarizeCard(candidate?.card),
    evidenceOmittedForByteBudget: true
  };
}

export function compactIssue(issue, candidateLimit) {
  if (!issue || typeof issue !== "object") return null;
  const captureSummary = issue.capture?.summary &&
    typeof issue.capture.summary === "object"
    ? Object.fromEntries(
        Object.entries(issue.capture.summary)
          .slice(0, 40)
          .map(([key, value]) => [
            boundedText(key, 120),
            typeof value === "number"
              ? (Number.isFinite(value) ? value : 0)
              : typeof value === "boolean"
                ? value
                : boundedText(value, 160)
          ])
      )
    : {};
  const capture = issue.capture && typeof issue.capture === "object"
    ? {
        schemaVersion: issue.capture.schemaVersion,
        requestId: boundedText(issue.capture.requestId, 240),
        status: boundedText(issue.capture.status, 80),
        capturedAt: boundedText(issue.capture.capturedAt, 40),
        summary: captureSummary,
        error: boundedText(issue.capture.error, 300),
        detailsOmittedForByteBudget: true
      }
    : null;

  return {
    id: boundedText(issue.id, 240),
    type: boundedText(issue.type, 80),
    targetEventId: boundedText(issue.targetEventId, 240),
    pageSessionId: boundedText(issue.pageSessionId, 240),
    createdAt: boundedText(issue.createdAt, 40),
    candidateFingerprints: Array.isArray(issue.candidateFingerprints)
      ? issue.candidateFingerprints.slice(0, candidateLimit)
        .map(value => boundedText(value, 1000))
      : [],
    capture
  };
}
