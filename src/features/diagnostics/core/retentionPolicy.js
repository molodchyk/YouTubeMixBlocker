// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { boundedText } from "./retentionEvidence.js";

export function candidatePriority(candidate, index) {
  const outcome = String(candidate?.outcome || "");
  const isManual = Boolean(candidate?.captureRequestId) ||
    outcome.startsWith("manual-");
  const isExplicit = outcome === "manual-likely-missed-mix" ||
    outcome === "unresolved-rd-link";
  const score = Math.max(-1000, Math.min(1000, Number(candidate?.score) || 0));

  return (isManual ? 3000000 : 0) +
    (isExplicit ? 1000000 : 0) +
    (score * 1000) +
    (Math.min(100, Number(candidate?.seenCount) || 0) * 10) +
    index;
}

export function retainBestCandidates(candidates, limit) {
  if (candidates.length <= limit) return candidates;
  const retainedIndexes = new Set(
    candidates
      .map((candidate, index) => ({
        index,
        priority: candidatePriority(candidate, index)
      }))
      .sort((left, right) => right.priority - left.priority)
      .slice(0, limit)
      .map(item => item.index)
  );

  return candidates.filter((_candidate, index) => retainedIndexes.has(index));
}

export function lowestPriorityCandidateIndex(candidates) {
  let selectedIndex = -1;
  let selectedPriority = Number.POSITIVE_INFINITY;

  candidates.forEach((candidate, index) => {
    const priority = candidatePriority(candidate, index);

    if (priority < selectedPriority) {
      selectedIndex = index;
      selectedPriority = priority;
    }
  });
  return selectedIndex;
}

function getReferencedEventIds(issues) {
  return new Set(
    (issues || [])
      .map(issue => String(issue?.targetEventId || ""))
      .filter(Boolean)
  );
}

export function retainReferencedEvents(events, issues, limit) {
  if (events.length <= limit) return events;
  const referenced = getReferencedEventIds(issues);
  const retainedIndexes = new Set();

  events.forEach((event, index) => {
    if (
      retainedIndexes.size < limit &&
      referenced.has(String(event?.eventId || ""))
    ) {
      retainedIndexes.add(index);
    }
  });
  events.forEach((_event, index) => {
    if (retainedIndexes.size < limit) retainedIndexes.add(index);
  });

  return events.filter((_event, index) => retainedIndexes.has(index));
}

export function getEventEvidenceReductionOrder(events, issues) {
  const referenced = getReferencedEventIds(issues);

  return events
    .map((event, index) => ({
      index,
      referenced: referenced.has(String(event?.eventId || ""))
    }))
    .sort((left, right) => (
      Number(left.referenced) - Number(right.referenced) ||
      right.index - left.index
    ))
    .map(item => item.index);
}

export function lowestPriorityEventIndex(events, issues) {
  const referenced = getReferencedEventIds(issues);

  for (let index = events.length - 1; index >= 0; index -= 1) {
    if (!referenced.has(String(events[index]?.eventId || ""))) return index;
  }
  return events.length - 1;
}

export function reconcileIssueCandidateReferences(details) {
  const retained = new Set(
    details.unblockedCandidates.map(candidate => candidate.fingerprint)
  );
  const reconcile = issue => {
    if (!issue || typeof issue !== "object") return;
    const fingerprints = Array.isArray(issue.candidateFingerprints)
      ? issue.candidateFingerprints
      : [];

    issue.candidateFingerprints = [...new Set(
      fingerprints.filter(fingerprint => retained.has(fingerprint))
    )];
    if (issue.capture && typeof issue.capture === "object") {
      issue.capture.summary = {
        ...(issue.capture.summary || {}),
        candidatesRetained: issue.candidateFingerprints.length
      };
    }
  };

  details.userIssues.forEach(reconcile);
  details.events.forEach(event => reconcile(event?.issue));
}

export function compactContext(details) {
  details.session = details.session && {
    id: boundedText(details.session.id, 240),
    startedAt: boundedText(details.session.startedAt, 40),
    navigationSequence: Number(details.session.navigationSequence) || 0,
    reason: boundedText(details.session.reason, 80)
  };
  details.build = details.build && {
    version: boundedText(details.build.version, 80),
    versionName: boundedText(details.build.versionName, 160),
    distribution: boundedText(details.build.distribution, 80)
  };
  details.browser = details.browser && {
    userAgent: boundedText(details.browser.userAgent, 500),
    platform: boundedText(details.browser.platform, 120),
    mobile: Boolean(details.browser.mobile),
    brands: Array.isArray(details.browser.brands)
      ? details.browser.brands.slice(0, 8).map(brand => ({
          brand: boundedText(brand?.brand, 80),
          version: boundedText(brand?.version, 40)
        }))
      : []
  };
  details.page = details.page && {
    url: boundedText(details.page.url, 1000),
    title: boundedText(details.page.title, 240),
    route: boundedText(details.page.route, 80),
    pathname: boundedText(details.page.pathname, 300),
    documentLanguage: boundedText(details.page.documentLanguage, 40),
    uiLanguage: boundedText(details.page.uiLanguage, 40),
    readyState: boundedText(details.page.readyState, 40),
    viewport: {
      width: Number(details.page.viewport?.width) || 0,
      height: Number(details.page.viewport?.height) || 0,
      devicePixelRatio:
        Number(details.page.viewport?.devicePixelRatio) || 0
    }
  };
  details.communication = {
    attempts: Number(details.communication?.attempts) || 0,
    failures: Number(details.communication?.failures) || 0,
    lastAttemptAt: boundedText(details.communication?.lastAttemptAt, 40),
    lastSuccessAt: boundedText(details.communication?.lastSuccessAt, 40),
    lastErrorAt: boundedText(details.communication?.lastErrorAt, 40),
    lastError: boundedText(details.communication?.lastError, 300)
  };
}

export function compactAggregates(details, retentionKeys) {
  details.bySurface = Object.fromEntries(
    Object.entries(details.bySurface || {})
      .slice(0, 20)
      .map(([key, value]) => [
        boundedText(key, 80),
        Number(value) || 0
      ])
  );
  details.scanHealth = Object.fromEntries(
    Object.entries(details.scanHealth || {})
      .slice(0, 120)
      .map(([key, value]) => [
        boundedText(key, 120),
        typeof value === "number"
          ? (Number.isFinite(value) ? value : 0)
          : boundedText(value, 300)
      ])
  );
  const allowedRetentionKeys = new Set(retentionKeys);

  Object.keys(details.retention).forEach(key => {
    if (!allowedRetentionKeys.has(key)) {
      delete details.retention[key];
    } else {
      details.retention[key] = Number(details.retention[key]) || 0;
    }
  });
}
