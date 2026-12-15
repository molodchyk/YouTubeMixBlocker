// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

// src/shared/youtubeSites.js
var DESKTOP_ORIGIN = "https://www.youtube.com";
var MOBILE_ORIGIN = "https://m.youtube.com";
var YOUTUBE_HOSTS = [DESKTOP_ORIGIN + "/*", MOBILE_ORIGIN + "/*"];
function isYouTubePage(url) {
  return !url.username && !url.password && !url.port && (url.protocol === "https:" && (url.origin === DESKTOP_ORIGIN || url.origin === MOBILE_ORIGIN) || url.protocol === "http:" && url.hostname === "www.youtube.com");
}
function parseYouTubePage(value) {
  try {
    const url = new URL(value);
    return isYouTubePage(url) ? url : null;
  } catch {
    return null;
  }
}

// src/platform/chrome/mobileAccess.js
var MOBILE_ACCESS = {
  origins: [MOBILE_ORIGIN + "/*"],
  permissions: ["scripting"]
};

// src/app/background/mobileScripts.js
var scripts = [
  {
    id: "ymb-mobile-images",
    matches: MOBILE_ACCESS.origins,
    persistAcrossSessions: true,
    js: ["browsing-images.js"],
    css: ["browsing-images.css"],
    runAt: "document_start"
  },
  {
    id: "ymb-mobile-content",
    matches: MOBILE_ACCESS.origins,
    persistAcrossSessions: true,
    js: ["content.js"],
    runAt: "document_idle"
  }
];
var ids = scripts.map((script) => script.id);
async function enableCurrentDocument({ scripting, tabs }) {
  const [tab] = await tabs.query({
    active: true,
    lastFocusedWindow: true,
    url: MOBILE_ACCESS.origins
  });
  if (!Number.isInteger(tab?.id) || parseYouTubePage(tab.url)?.origin !== MOBILE_ORIGIN) return;
  const [probe] = await scripting.executeScript({
    target: { tabId: tab.id },
    func: (origin) => location.origin === origin && !globalThis[/* @__PURE__ */ Symbol.for("ymb.content")],
    args: [MOBILE_ORIGIN]
  });
  if (!probe?.result || !probe.documentId || probe.frameId !== 0) return;
  const target = { tabId: tab.id, documentIds: [probe.documentId] };
  await scripting.insertCSS({ target, files: scripts[0].css });
  await scripting.executeScript({ target, files: scripts.flatMap((script) => script.js) });
}
async function reconcile(api, attach) {
  if (!await api.permissions.contains({ permissions: MOBILE_ACCESS.permissions })) return;
  const allowed = await api.permissions.contains(MOBILE_ACCESS);
  const existing = await api.scripting.getRegisteredContentScripts({ ids });
  if (!allowed) {
    if (existing.length) {
      await api.scripting.unregisterContentScripts({ ids: existing.map((script) => script.id) });
    }
    return;
  }
  const missing = scripts.filter((script) => !existing.some((item) => item.id === script.id));
  if (missing.length) await api.scripting.registerContentScripts(missing);
  if (attach && await api.permissions.contains(MOBILE_ACCESS)) await enableCurrentDocument(api);
}
function listenForMobileAccess(api) {
  let pending = Promise.resolve();
  function sync(attach = false) {
    pending = pending.then(() => reconcile(api, attach)).catch(() => {
    });
    return pending;
  }
  const affected = (change) => change?.origins?.includes(MOBILE_ACCESS.origins[0]) || change?.permissions?.includes("scripting");
  api.runtime.onInstalled.addListener(() => sync());
  api.runtime.onStartup.addListener(() => sync());
  api.permissions.onAdded.addListener((change) => affected(change) && sync(true));
  api.permissions.onRemoved.addListener((change) => affected(change) && sync());
}

// src/features/diagnostics/background/summary.js
function summarizeCard(event) {
  const { eventId, surface, videoId, listId, label, triggerLink, card } = event;
  const position = event.position || card?.position;
  return {
    eventId,
    surface,
    videoId,
    listId,
    label,
    url: event.url || triggerLink?.url || card?.primaryLink?.url,
    position: position && { slot: position.slot, totalSlots: position.totalSlots },
    triggerLink: triggerLink && {
      videoId: triggerLink.videoId,
      ariaLabel: triggerLink.ariaLabel
    },
    card: card && {
      title: card.title,
      primaryVideoId: card.primaryVideoId,
      primaryLink: card.primaryLink && { videoId: card.primaryLink.videoId }
    }
  };
}
function summarizePage(details) {
  const { session, page, events, userIssues } = details;
  return {
    diagnosticContext: {
      session: session && { id: session.id },
      page: page && { url: page.url, pathname: page.pathname }
    },
    currentPageBlocked: details.count,
    currentPageBlockedPlacements: details.placements,
    currentPageBlockedBySurface: details.bySurface,
    currentPageBlockedItems: events.filter((event) => event.type === "card-blocked").map(summarizeCard),
    currentPageUrlCleanEvents: events.filter((event) => event.type === "url-cleaned").map(({ cleanedUrl }) => ({ cleanedUrl })),
    currentPageUserIssues: userIssues.map(({ type, targetEventId, capture }) => ({
      type,
      targetEventId,
      capture: capture && {
        status: capture.status,
        summary: { likelyCandidates: capture.summary?.likelyCandidates }
      }
    }))
  };
}

// src/features/diagnostics/core/retentionEvidence.js
function boundedText(value, limit) {
  return String(value || "").slice(0, limit);
}
function compactIdentity(identity) {
  if (!identity || typeof identity !== "object") return null;
  return {
    tag: boundedText(identity.tag, 80),
    id: boundedText(identity.id, 120),
    classes: Array.isArray(identity.classes) ? identity.classes.slice(0, 8).map((value) => boundedText(value, 100)) : [],
    role: boundedText(identity.role, 80)
  };
}
function compactLink(link) {
  if (!link || typeof link !== "object") return null;
  return {
    url: boundedText(link.url, 1e3),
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
function summarizeCard2(card) {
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
function compactEvent(event) {
  if (!event || typeof event !== "object") return false;
  const changed = compactCard(event.card);
  if (changed) event.evidenceCompactedForByteBudget = true;
  return changed;
}
function summarizeEvent(event, candidateLimit) {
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
    url: boundedText(event.url, 1e3),
    userAssessment: boundedText(event.userAssessment, 80),
    issue: event.issue ? compactIssue(event.issue, candidateLimit) : void 0,
    storageSequence: Number(event.storageSequence) || 0,
    evidenceOmittedForByteBudget: true
  };
}
function compactCandidate(candidate) {
  if (!candidate || typeof candidate !== "object") return false;
  const changed = compactCard(candidate.card);
  if (changed) candidate.evidenceCompactedForByteBudget = true;
  return changed;
}
function summarizeCandidate(candidate) {
  return {
    fingerprint: boundedText(candidate?.fingerprint, 1e3),
    contentFingerprint: boundedText(candidate?.contentFingerprint, 1e3),
    placementKey: boundedText(candidate?.placementKey, 1e3),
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
    evidence: Array.isArray(candidate?.evidence) ? candidate.evidence.slice(0, 8).map((value) => boundedText(value, 160)) : [],
    card: summarizeCard2(candidate?.card),
    evidenceOmittedForByteBudget: true
  };
}
function compactIssue(issue, candidateLimit) {
  if (!issue || typeof issue !== "object") return null;
  const captureSummary = issue.capture?.summary && typeof issue.capture.summary === "object" ? Object.fromEntries(
    Object.entries(issue.capture.summary).slice(0, 40).map(([key, value]) => [
      boundedText(key, 120),
      typeof value === "number" ? Number.isFinite(value) ? value : 0 : typeof value === "boolean" ? value : boundedText(value, 160)
    ])
  ) : {};
  const capture = issue.capture && typeof issue.capture === "object" ? {
    schemaVersion: issue.capture.schemaVersion,
    requestId: boundedText(issue.capture.requestId, 240),
    status: boundedText(issue.capture.status, 80),
    capturedAt: boundedText(issue.capture.capturedAt, 40),
    summary: captureSummary,
    error: boundedText(issue.capture.error, 300),
    detailsOmittedForByteBudget: true
  } : null;
  return {
    id: boundedText(issue.id, 240),
    type: boundedText(issue.type, 80),
    targetEventId: boundedText(issue.targetEventId, 240),
    pageSessionId: boundedText(issue.pageSessionId, 240),
    createdAt: boundedText(issue.createdAt, 40),
    candidateFingerprints: Array.isArray(issue.candidateFingerprints) ? issue.candidateFingerprints.slice(0, candidateLimit).map((value) => boundedText(value, 1e3)) : [],
    capture
  };
}

// src/features/diagnostics/core/retentionPolicy.js
function candidatePriority(candidate, index) {
  const outcome = String(candidate?.outcome || "");
  const isManual = Boolean(candidate?.captureRequestId) || outcome.startsWith("manual-");
  const isExplicit = outcome === "manual-likely-missed-mix" || outcome === "unresolved-rd-link";
  const score = Math.max(-1e3, Math.min(1e3, Number(candidate?.score) || 0));
  return (isManual ? 3e6 : 0) + (isExplicit ? 1e6 : 0) + score * 1e3 + Math.min(100, Number(candidate?.seenCount) || 0) * 10 + index;
}
function retainBestCandidates(candidates, limit) {
  if (candidates.length <= limit) return candidates;
  const retainedIndexes = new Set(
    candidates.map((candidate, index) => ({
      index,
      priority: candidatePriority(candidate, index)
    })).sort((left, right) => right.priority - left.priority).slice(0, limit).map((item) => item.index)
  );
  return candidates.filter((_candidate, index) => retainedIndexes.has(index));
}
function lowestPriorityCandidateIndex(candidates) {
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
    (issues || []).map((issue) => String(issue?.targetEventId || "")).filter(Boolean)
  );
}
function retainReferencedEvents(events, issues, limit) {
  if (events.length <= limit) return events;
  const referenced = getReferencedEventIds(issues);
  const retainedIndexes = /* @__PURE__ */ new Set();
  events.forEach((event, index) => {
    if (retainedIndexes.size < limit && referenced.has(String(event?.eventId || ""))) {
      retainedIndexes.add(index);
    }
  });
  events.forEach((_event, index) => {
    if (retainedIndexes.size < limit) retainedIndexes.add(index);
  });
  return events.filter((_event, index) => retainedIndexes.has(index));
}
function getEventEvidenceReductionOrder(events, issues) {
  const referenced = getReferencedEventIds(issues);
  return events.map((event, index) => ({
    index,
    referenced: referenced.has(String(event?.eventId || ""))
  })).sort((left, right) => Number(left.referenced) - Number(right.referenced) || right.index - left.index).map((item) => item.index);
}
function lowestPriorityEventIndex(events, issues) {
  const referenced = getReferencedEventIds(issues);
  for (let index = events.length - 1; index >= 0; index -= 1) {
    if (!referenced.has(String(events[index]?.eventId || ""))) return index;
  }
  return events.length - 1;
}
function reconcileIssueCandidateReferences(details) {
  const retained = new Set(
    details.unblockedCandidates.map((candidate) => candidate.fingerprint)
  );
  const reconcile2 = (issue) => {
    if (!issue || typeof issue !== "object") return;
    const fingerprints = Array.isArray(issue.candidateFingerprints) ? issue.candidateFingerprints : [];
    issue.candidateFingerprints = [...new Set(
      fingerprints.filter((fingerprint) => retained.has(fingerprint))
    )];
    if (issue.capture && typeof issue.capture === "object") {
      issue.capture.summary = {
        ...issue.capture.summary || {},
        candidatesRetained: issue.candidateFingerprints.length
      };
    }
  };
  details.userIssues.forEach(reconcile2);
  details.events.forEach((event) => reconcile2(event?.issue));
}
function compactContext(details) {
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
    brands: Array.isArray(details.browser.brands) ? details.browser.brands.slice(0, 8).map((brand) => ({
      brand: boundedText(brand?.brand, 80),
      version: boundedText(brand?.version, 40)
    })) : []
  };
  details.page = details.page && {
    url: boundedText(details.page.url, 1e3),
    title: boundedText(details.page.title, 240),
    route: boundedText(details.page.route, 80),
    pathname: boundedText(details.page.pathname, 300),
    documentLanguage: boundedText(details.page.documentLanguage, 40),
    uiLanguage: boundedText(details.page.uiLanguage, 40),
    readyState: boundedText(details.page.readyState, 40),
    viewport: {
      width: Number(details.page.viewport?.width) || 0,
      height: Number(details.page.viewport?.height) || 0,
      devicePixelRatio: Number(details.page.viewport?.devicePixelRatio) || 0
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
function compactAggregates(details, retentionKeys) {
  details.bySurface = Object.fromEntries(
    Object.entries(details.bySurface || {}).slice(0, 20).map(([key, value]) => [
      boundedText(key, 80),
      Number(value) || 0
    ])
  );
  details.scanHealth = Object.fromEntries(
    Object.entries(details.scanHealth || {}).slice(0, 120).map(([key, value]) => [
      boundedText(key, 120),
      typeof value === "number" ? Number.isFinite(value) ? value : 0 : boundedText(value, 300)
    ])
  );
  const allowedRetentionKeys = new Set(retentionKeys);
  Object.keys(details.retention).forEach((key) => {
    if (!allowedRetentionKeys.has(key)) {
      delete details.retention[key];
    } else {
      details.retention[key] = Number(details.retention[key]) || 0;
    }
  });
}

// src/features/diagnostics/core/retention.js
var MAX_DIAGNOSTIC_EVENTS = 40;
var MAX_UNBLOCKED_CANDIDATES = 20;
var MAX_USER_ISSUES = 20;
var MAX_LIST_SUMMARIES = 100;
var MAX_DIAGNOSTIC_BYTES = 18e4;
var BYTE_TARGET = MAX_DIAGNOSTIC_BYTES - 64;
var DIAGNOSTIC_KEYS = /* @__PURE__ */ new Set([
  "schemaVersion",
  "session",
  "build",
  "browser",
  "page",
  "communication",
  "count",
  "placements",
  "bySurface",
  "byListId",
  "events",
  "recentScanBatchIds",
  "unblockedCandidates",
  "userIssues",
  "scanHealth",
  "retention"
]);
function createRetentionState() {
  return {
    eventLimit: MAX_DIAGNOSTIC_EVENTS,
    totalEvents: 0,
    droppedEvents: 0,
    candidateLimit: MAX_UNBLOCKED_CANDIDATES,
    totalUniqueCandidates: 0,
    droppedCandidates: 0,
    droppedCandidateRecords: 0,
    listSummaryLimit: MAX_LIST_SUMMARIES,
    totalUniqueListIds: 0,
    droppedListSummaries: 0,
    byteLimit: MAX_DIAGNOSTIC_BYTES,
    approximateBytes: 0,
    compactedForByteBudget: 0,
    droppedForByteBudget: 0
  };
}
function serializedBytes(value) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}
function updateDerivedRetention(details) {
  const retention = details.retention;
  retention.droppedEvents = Math.max(
    retention.droppedEvents || 0,
    Math.max(0, retention.totalEvents - details.events.length)
  );
  retention.droppedCandidates = Math.max(
    retention.droppedCandidates || 0,
    Math.max(
      0,
      retention.totalUniqueCandidates - details.unblockedCandidates.length
    )
  );
  retention.droppedListSummaries = Math.max(
    retention.droppedListSummaries || 0,
    Math.max(
      0,
      retention.totalUniqueListIds - Object.keys(details.byListId).length
    )
  );
}
function setApproximateBytes(details) {
  details.retention.approximateBytes = 0;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const bytes = serializedBytes(details);
    if (details.retention.approximateBytes === bytes) return bytes;
    details.retention.approximateBytes = bytes;
  }
  return serializedBytes(details);
}
function removeUnknownTopLevelKeys(details) {
  Object.keys(details).forEach((key) => {
    if (!DIAGNOSTIC_KEYS.has(key)) delete details[key];
  });
}
function compactListSummaries(details) {
  details.byListId = Object.fromEntries(
    Object.entries(details.byListId).map(([listId, summary]) => [
      listId,
      {
        count: Number(summary?.count) || 0,
        surfaces: summary?.surfaces || {},
        labels: Array.isArray(summary?.labels) ? summary.labels.slice(0, 1).map((value) => boundedText(value, 160)) : []
      }
    ])
  );
}
function dropLastListSummary(details) {
  const entries = Object.entries(details.byListId);
  entries.pop();
  details.byListId = Object.fromEntries(entries);
}
function enforceDiagnosticRetention(details) {
  const next = details;
  const retention = next.retention;
  removeUnknownTopLevelKeys(next);
  next.userIssues = next.userIssues.slice(0, MAX_USER_ISSUES);
  next.events = retainReferencedEvents(
    next.events,
    next.userIssues,
    MAX_DIAGNOSTIC_EVENTS
  );
  next.unblockedCandidates = retainBestCandidates(
    next.unblockedCandidates,
    MAX_UNBLOCKED_CANDIDATES
  );
  next.byListId = Object.fromEntries(
    Object.entries(next.byListId).slice(0, MAX_LIST_SUMMARIES)
  );
  updateDerivedRetention(next);
  reconcileIssueCandidateReferences(next);
  retention.approximateBytes = 0;
  let bytes = serializedBytes(next);
  const eventReductionOrder = getEventEvidenceReductionOrder(
    next.events,
    next.userIssues
  );
  for (const index of eventReductionOrder) {
    if (bytes <= BYTE_TARGET) break;
    if (compactEvent(next.events[index])) {
      retention.compactedForByteBudget += 1;
      bytes = serializedBytes(next);
    }
  }
  const candidateOrder = next.unblockedCandidates.map((candidate, index) => ({
    index,
    priority: candidatePriority(candidate, index)
  })).sort((left, right) => left.priority - right.priority);
  for (const item of candidateOrder) {
    if (bytes <= BYTE_TARGET) break;
    if (compactCandidate(next.unblockedCandidates[item.index])) {
      retention.compactedForByteBudget += 1;
      bytes = serializedBytes(next);
    }
  }
  if (bytes > BYTE_TARGET) {
    compactContext(next);
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  for (const index of eventReductionOrder) {
    if (bytes <= BYTE_TARGET) break;
    next.events[index] = summarizeEvent(
      next.events[index],
      MAX_UNBLOCKED_CANDIDATES
    );
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  for (const item of candidateOrder) {
    if (bytes <= BYTE_TARGET) break;
    next.unblockedCandidates[item.index] = summarizeCandidate(
      next.unblockedCandidates[item.index]
    );
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  while (bytes > BYTE_TARGET && next.unblockedCandidates.length > 0) {
    const index = lowestPriorityCandidateIndex(next.unblockedCandidates);
    next.unblockedCandidates.splice(index, 1);
    retention.droppedForByteBudget += 1;
    reconcileIssueCandidateReferences(next);
    bytes = serializedBytes(next);
  }
  if (bytes > BYTE_TARGET) {
    next.userIssues = next.userIssues.map((issue) => compactIssue(issue, MAX_UNBLOCKED_CANDIDATES));
    next.events = next.events.map((event) => event?.issue ? {
      ...event,
      issue: compactIssue(event.issue, MAX_UNBLOCKED_CANDIDATES)
    } : event);
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  while (bytes > BYTE_TARGET && next.userIssues.length > 1) {
    next.userIssues.pop();
    retention.droppedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  if (bytes > BYTE_TARGET) {
    compactListSummaries(next);
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  while (bytes > BYTE_TARGET && Object.keys(next.byListId).length > 0) {
    dropLastListSummary(next);
    retention.droppedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  while (bytes > BYTE_TARGET && next.events.length > 1) {
    const index = lowestPriorityEventIndex(next.events, next.userIssues);
    next.events.splice(index, 1);
    retention.droppedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  if (bytes > BYTE_TARGET && next.events.length === 1) {
    next.events[0] = summarizeEvent(
      next.events[0],
      MAX_UNBLOCKED_CANDIDATES
    );
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  if (bytes > BYTE_TARGET) {
    next.recentScanBatchIds = next.recentScanBatchIds.slice(-10);
    retention.compactedForByteBudget += 1;
    bytes = serializedBytes(next);
  }
  if (bytes > BYTE_TARGET) {
    next.events = [];
    next.userIssues = [];
    next.byListId = {};
    next.unblockedCandidates = [];
    next.recentScanBatchIds = [];
    compactContext(next);
    compactAggregates(next, Object.keys(createRetentionState()));
    retention.droppedForByteBudget += 1;
  }
  reconcileIssueCandidateReferences(next);
  updateDerivedRetention(next);
  const finalBytes = setApproximateBytes(next);
  if (finalBytes > MAX_DIAGNOSTIC_BYTES) {
    next.session = null;
    next.build = null;
    next.browser = null;
    next.page = null;
    next.communication = {};
    next.bySurface = {};
    next.scanHealth = {};
    retention.droppedForByteBudget += 1;
    setApproximateBytes(next);
  }
  return next;
}

// src/features/diagnostics/core/sanitize.js
function cloneDiagnosticValue(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}
function sanitizeDiagnosticValue(value, depth = 0) {
  if (value == null || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") return value.slice(0, 1500);
  if (depth >= 9) return "[depth-limited]";
  if (Array.isArray(value)) {
    return value.slice(0, 100).map((item) => sanitizeDiagnosticValue(item, depth + 1));
  }
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).slice(0, 120).map(([key, item]) => [
        String(key).slice(0, 120),
        sanitizeDiagnosticValue(item, depth + 1)
      ])
    );
  }
  return String(value).slice(0, 1500);
}

// src/features/diagnostics/core/schema.js
var DIAGNOSTIC_SCHEMA_VERSION = 2;

// src/features/diagnostics/core/normalization.js
function createSurfaceCounts() {
  return {
    recommendations: 0,
    search: 0,
    watchSidebar: 0,
    endScreen: 0
  };
}
function createDefaultPageDiagnostics() {
  return {
    schemaVersion: DIAGNOSTIC_SCHEMA_VERSION,
    session: null,
    build: null,
    browser: null,
    page: null,
    communication: {
      attempts: 0,
      failures: 0,
      lastAttemptAt: "",
      lastSuccessAt: "",
      lastErrorAt: "",
      lastError: ""
    },
    count: 0,
    placements: 0,
    bySurface: createSurfaceCounts(),
    byListId: {},
    events: [],
    recentScanBatchIds: [],
    unblockedCandidates: [],
    userIssues: [],
    scanHealth: {
      scanPasses: 0,
      linksInspected: 0,
      rdLinksSeen: 0,
      standaloneRdLinks: 0,
      blocked: 0,
      alreadyBlocked: 0,
      unresolved: 0,
      potentialUnblocked: 0,
      candidateRecordsDropped: 0,
      candidateEvidenceCompacted: 0,
      mutationBatches: 0,
      mutationsObserved: 0,
      rootsQueued: 0,
      rootsCoalesced: 0,
      rootsSkipped: 0,
      rootsScanned: 0,
      rootsDisconnected: 0,
      rootsIrrelevantAtFlush: 0,
      recycledRenderersRestored: 0,
      lastScanAt: "",
      manualCaptures: 0,
      manualCandidatesCaptured: 0,
      manualCandidatesOmitted: 0,
      manualLikelyCandidates: 0,
      manualEmptyCaptures: 0,
      manualCaptureFailures: 0,
      lastManualCaptureAt: ""
    },
    retention: createRetentionState()
  };
}
function getSourceEvents(details) {
  if (Array.isArray(details.events)) return details.events;
  if (!Array.isArray(details.items)) return [];
  return details.items.map((item) => ({
    ...item,
    type: item.type || "card-blocked"
  }));
}
function normalizePageDiagnostics(value) {
  const defaults = createDefaultPageDiagnostics();
  const raw = value && typeof value === "object" ? value : {};
  const details = sanitizeDiagnosticValue(raw);
  const events = getSourceEvents(details);
  const candidates = Array.isArray(details.unblockedCandidates) ? details.unblockedCandidates : [];
  const issues = Array.isArray(details.userIssues) ? details.userIssues : [];
  const byListId = details.byListId || {};
  const rawEvents = Array.isArray(raw.events) ? raw.events : Array.isArray(raw.items) ? raw.items : [];
  const rawCandidates = Array.isArray(raw.unblockedCandidates) ? raw.unblockedCandidates : [];
  const rawListCount = raw.byListId && typeof raw.byListId === "object" ? Object.keys(raw.byListId).length : 0;
  return enforceDiagnosticRetention({
    ...defaults,
    ...cloneDiagnosticValue(details),
    schemaVersion: DIAGNOSTIC_SCHEMA_VERSION,
    count: Math.max(
      Number(details.count) || 0,
      Object.keys(byListId).length,
      rawListCount
    ),
    bySurface: {
      ...defaults.bySurface,
      ...details.bySurface || {}
    },
    byListId: cloneDiagnosticValue(byListId),
    events: cloneDiagnosticValue(events),
    recentScanBatchIds: Array.isArray(details.recentScanBatchIds) ? details.recentScanBatchIds.slice(-100) : [],
    unblockedCandidates: cloneDiagnosticValue(candidates),
    userIssues: cloneDiagnosticValue(issues),
    scanHealth: {
      ...defaults.scanHealth,
      ...details.scanHealth || {}
    },
    retention: {
      ...defaults.retention,
      ...details.retention || {},
      totalEvents: Math.max(
        Number(details.retention?.totalEvents) || 0,
        rawEvents.length
      ),
      totalUniqueCandidates: Math.max(
        Number(details.retention?.totalUniqueCandidates) || 0,
        rawCandidates.length
      ),
      totalUniqueListIds: Math.max(
        Number(details.retention?.totalUniqueListIds) || 0,
        Number(details.count) || 0,
        rawListCount
      )
    }
  });
}

// src/features/diagnostics/core/model.js
var surfaceNames = Object.keys(createSurfaceCounts());
function initializePageDiagnostics(context) {
  const details = createDefaultPageDiagnostics();
  const safeContext = sanitizeDiagnosticValue(context || {});
  details.session = safeContext.session || null;
  details.build = safeContext.build || null;
  details.browser = safeContext.browser || null;
  details.page = safeContext.page || null;
  details.communication = {
    ...details.communication,
    ...safeContext.communication || {}
  };
  return details;
}
function appendEvent(details, event) {
  const next = normalizePageDiagnostics(details);
  const safeEvent = {
    ...sanitizeDiagnosticValue(event || {}),
    storageSequence: next.retention.totalEvents + 1
  };
  next.events = [safeEvent, ...next.events];
  next.retention.totalEvents += 1;
  return next;
}
function normalizeSurface(surface) {
  return surfaceNames.includes(surface) ? surface : "recommendations";
}
function recordBlockedEvent(details, surface, event) {
  const safeSurface = normalizeSurface(surface);
  const safeEvent = {
    ...sanitizeDiagnosticValue(event || {}),
    type: "card-blocked",
    surface: safeSurface
  };
  const next = appendEvent(details, safeEvent);
  const listKey = safeEvent.listId || safeEvent.url || "unknown";
  const hasListSummary = Object.hasOwn(next.byListId, listKey);
  const previous = next.byListId[listKey] || {
    count: 0,
    surfaces: {},
    labels: []
  };
  const label = String(safeEvent.label || "").slice(0, 160);
  next.placements += 1;
  next.bySurface[safeSurface] += 1;
  if (hasListSummary || Object.keys(next.byListId).length < MAX_LIST_SUMMARIES) {
    next.byListId[listKey] = {
      count: previous.count + 1,
      surfaces: {
        ...previous.surfaces,
        [safeSurface]: (previous.surfaces[safeSurface] || 0) + 1
      },
      labels: label && !previous.labels.includes(label) ? [...previous.labels, label].slice(0, 5) : previous.labels
    };
  }
  if (!hasListSummary) next.count += 1;
  next.retention.totalUniqueListIds = Math.max(
    next.retention.totalUniqueListIds,
    next.count
  );
  return enforceDiagnosticRetention(next);
}
function recordUrlCleanEvent(details, event) {
  return enforceDiagnosticRetention(appendEvent(details, {
    ...sanitizeDiagnosticValue(event || {}),
    type: "url-cleaned"
  }));
}
function mergeCandidates(current, incoming) {
  const candidates = new Map(
    current.map((candidate) => [candidate.fingerprint, candidate])
  );
  incoming.forEach((candidate) => {
    const safe = sanitizeDiagnosticValue(candidate);
    const fingerprint = String(
      safe.fingerprint || safe.triggerLink?.url || safe.card?.primaryLink?.url || JSON.stringify(safe)
    ).slice(0, 1e3);
    const previous = candidates.get(fingerprint);
    candidates.set(fingerprint, {
      ...safe,
      fingerprint,
      firstSeenAt: previous?.firstSeenAt || safe.observedAt || "",
      lastSeenAt: safe.observedAt || previous?.lastSeenAt || "",
      seenCount: (previous?.seenCount || 0) + 1
    });
  });
  return Array.from(candidates.values());
}
function recordScan(details, summary, candidates) {
  const next = normalizePageDiagnostics(details);
  const batchId = String(summary?.batchId || "").slice(0, 240);
  if (batchId && next.recentScanBatchIds.includes(batchId)) return next;
  for (const key of [
    "scanPasses",
    "linksInspected",
    "rdLinksSeen",
    "standaloneRdLinks",
    "blocked",
    "alreadyBlocked",
    "unresolved",
    "potentialUnblocked",
    "candidateRecordsDropped",
    "candidateEvidenceCompacted",
    "mutationBatches",
    "mutationsObserved",
    "rootsQueued",
    "rootsCoalesced",
    "rootsSkipped",
    "rootsScanned",
    "rootsDisconnected",
    "rootsIrrelevantAtFlush",
    "recycledRenderersRestored"
  ]) {
    next.scanHealth[key] += Number(summary?.[key]) || 0;
  }
  next.scanHealth.lastScanAt = String(summary?.lastScanAt || "").slice(0, 40);
  const merged = mergeCandidates(
    next.unblockedCandidates,
    Array.isArray(candidates) ? candidates : []
  );
  next.retention.totalUniqueCandidates = merged.length + next.retention.droppedCandidates;
  next.unblockedCandidates = merged;
  next.retention.droppedCandidateRecords += Number(summary?.candidateRecordsDropped) || 0;
  if (batchId) {
    next.recentScanBatchIds = [...next.recentScanBatchIds, batchId].slice(-100);
  }
  return enforceDiagnosticRetention(next);
}
function recordManualCapture(details, capture, candidates) {
  const next = normalizePageDiagnostics(details);
  const safeCapture = sanitizeDiagnosticValue(capture || {});
  const safeCandidates = Array.isArray(candidates) ? candidates : [];
  const merged = mergeCandidates(next.unblockedCandidates, safeCandidates);
  const status = String(safeCapture.status || "failed");
  const summary = safeCapture.summary || {};
  next.retention.totalUniqueCandidates = merged.length + next.retention.droppedCandidates;
  next.unblockedCandidates = merged;
  next.scanHealth.manualCaptures += 1;
  next.scanHealth.manualCandidatesCaptured += safeCandidates.length;
  next.scanHealth.manualCandidatesOmitted += Number(summary.candidatesOmitted) || 0;
  next.scanHealth.manualLikelyCandidates += Number(summary.likelyCandidates) || 0;
  if (status === "empty") next.scanHealth.manualEmptyCaptures += 1;
  if (!["captured", "empty"].includes(status)) {
    next.scanHealth.manualCaptureFailures += 1;
  }
  next.scanHealth.lastManualCaptureAt = String(
    safeCapture.capturedAt || ""
  ).slice(0, 40);
  return enforceDiagnosticRetention(next);
}
function hasScanBatch(details, batchId) {
  return Boolean(batchId) && normalizePageDiagnostics(details).recentScanBatchIds.includes(batchId);
}
function recordUserIssue(details, issue) {
  const current = normalizePageDiagnostics(details);
  const safeIssue = sanitizeDiagnosticValue({
    id: issue?.id || `issue-${Date.now()}`,
    type: issue?.type || "unknown",
    targetEventId: issue?.targetEventId || "",
    pageSessionId: issue?.pageSessionId || "",
    createdAt: issue?.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
    candidateFingerprints: issue?.candidateFingerprints || [],
    capture: issue?.capture || null
  });
  const sequence = Math.max(
    0,
    ...current.events.map((event) => Number(event.sequence) || 0)
  ) + 1;
  const next = appendEvent(current, {
    eventId: safeIssue.id,
    sequence,
    type: "user-issue",
    observedAt: safeIssue.createdAt,
    issue: safeIssue
  });
  next.userIssues = [safeIssue, ...next.userIssues].slice(0, 20);
  next.events = next.events.map((event) => event.eventId && event.eventId === safeIssue.targetEventId ? { ...event, userAssessment: safeIssue.type } : event);
  return enforceDiagnosticRetention(next);
}
function recordCommunicationHealth(details, health) {
  const next = normalizePageDiagnostics(details);
  next.communication = {
    ...next.communication,
    ...sanitizeDiagnosticValue(health || {})
  };
  return enforceDiagnosticRetention(next);
}
function hasDiagnosticEvent(details, eventId) {
  if (!eventId) return false;
  return normalizePageDiagnostics(details).events.some((event) => event.eventId === eventId);
}
function getBlockedEvents(details) {
  return normalizePageDiagnostics(details).events.filter((event) => event.type === "card-blocked");
}
function getUrlCleanEvents(details) {
  return normalizePageDiagnostics(details).events.filter((event) => event.type === "url-cleaned");
}

// src/features/diagnostics/background/storage.js
var LEGACY_COUNTS_KEY = "tabBlockedCounts";
var LEGACY_DETAILS_KEY = "tabBlockedDetails";
var DETAILS_PREFIX = "tabDiagnostics:";
var COUNT_PREFIX = "tabBlockedCount:";
var cache = /* @__PURE__ */ new Map();
var writeQueue = Promise.resolve();
function enqueueWrite(task) {
  writeQueue = writeQueue.catch(() => {
  }).then(task);
  return writeQueue;
}
function detailsKey(tabId) {
  return `${DETAILS_PREFIX}${tabId}`;
}
function countKey(tabId) {
  return `${COUNT_PREFIX}${tabId}`;
}
async function getSession(keys) {
  if (!chrome.storage.session) return {};
  return chrome.storage.session.get(keys);
}
async function getTabCounts(tabIds) {
  await writeQueue.catch(() => {
  });
  const missing = tabIds.filter((id) => !cache.has(id));
  const stored = missing.length ? await getSession([...missing.map(countKey), LEGACY_COUNTS_KEY]).catch(() => ({})) : {};
  return new Map(tabIds.map((id) => {
    const count = Number(cache.get(id)?.count ?? stored[countKey(id)] ?? stored[LEGACY_COUNTS_KEY]?.[id]);
    return [id, Number.isSafeInteger(count) && count > 0 ? count : 0];
  }));
}
async function getPageDiagnostics(tabId) {
  if (!tabId) return createDefaultPageDiagnostics();
  if (cache.has(tabId)) return normalizePageDiagnostics(cache.get(tabId));
  await writeQueue.catch(() => {
  });
  const keys = [
    detailsKey(tabId),
    LEGACY_DETAILS_KEY,
    LEGACY_COUNTS_KEY
  ];
  const stored = await getSession(keys);
  const legacyDetails = stored[LEGACY_DETAILS_KEY]?.[String(tabId)];
  const details = normalizePageDiagnostics(
    stored[detailsKey(tabId)] || legacyDetails
  );
  const legacyCount = Number.parseInt(
    stored[LEGACY_COUNTS_KEY]?.[String(tabId)],
    10
  );
  if (details.count === 0 && Number.isSafeInteger(legacyCount) && legacyCount > 0) {
    details.count = legacyCount;
    details.retention.totalUniqueListIds = Math.max(
      details.retention.totalUniqueListIds,
      legacyCount
    );
  }
  cache.set(tabId, details);
  return normalizePageDiagnostics(details);
}
async function setPageDiagnostics(tabId, details) {
  if (!tabId) return;
  const normalized = normalizePageDiagnostics(details);
  cache.set(tabId, normalized);
  if (!chrome.storage.session) return;
  await enqueueWrite(async () => {
    const values = {
      [detailsKey(tabId)]: normalized
    };
    if (normalized.count > 0) {
      values[countKey(tabId)] = normalized.count;
      await chrome.storage.session.set(values);
    } else {
      await chrome.storage.session.set(values);
      await chrome.storage.session.remove(countKey(tabId));
    }
  });
}
async function clearPageDiagnostics(tabId, nextDetails) {
  if (!tabId) return;
  if (nextDetails) {
    await setPageDiagnostics(tabId, nextDetails);
    return;
  }
  cache.delete(tabId);
  if (!chrome.storage.session) return;
  await enqueueWrite(() => chrome.storage.session.remove([
    detailsKey(tabId),
    countKey(tabId)
  ]));
}
async function clearAllPageDiagnostics() {
  await writeQueue.catch(() => {
  });
  const stored = await getSession(null);
  const storedTabIds = Object.keys(stored).filter((key) => key.startsWith(DETAILS_PREFIX)).map((key) => Number(key.slice(DETAILS_PREFIX.length))).filter(Number.isInteger);
  const tabIds = [.../* @__PURE__ */ new Set([...cache.keys(), ...storedTabIds])];
  const keys = Object.keys(stored).filter((key) => key === LEGACY_COUNTS_KEY || key === LEGACY_DETAILS_KEY || key.startsWith(DETAILS_PREFIX) || key.startsWith(COUNT_PREFIX));
  cache.clear();
  if (chrome.storage.session && keys.length > 0) {
    await enqueueWrite(() => chrome.storage.session.remove(keys));
  }
  return tabIds;
}

// src/features/diagnostics/background/runtime.js
async function initializeTabDiagnostics(tabId, context) {
  const current = await getPageDiagnostics(tabId);
  if (context?.session?.id && current.session?.id === context.session.id) {
    await setPageDiagnostics(tabId, current);
    return { accepted: false, duplicate: true, details: current };
  }
  let next = initializePageDiagnostics(context);
  const nextPageUrl = context?.page?.url || "";
  const transitionEvents = getUrlCleanEvents(current).filter((event) => {
    const age = Date.now() - Date.parse(event.observedAt || "");
    if (!Number.isFinite(age) || age > 1e4) return false;
    try {
      return new URL(event.cleanedUrl, current.page?.url || nextPageUrl).href === new URL(nextPageUrl).href;
    } catch (_error) {
      return false;
    }
  });
  transitionEvents.reverse().forEach((event) => {
    next = recordUrlCleanEvent(next, {
      ...event,
      carriedFromPageSessionId: event.pageSessionId || "",
      pageSessionId: next.session?.id || "",
      sequence: 0,
      transitionCarried: true
    });
  });
  await setPageDiagnostics(tabId, next);
  return { accepted: true, duplicate: false, details: next };
}
async function addBlockedEvent(tabId, surface, event, deliveryHealth) {
  const stored = await getPageDiagnostics(tabId);
  const current = recordCommunicationHealth(stored, deliveryHealth);
  if (current.session?.id !== event?.pageSessionId) {
    return { accepted: false, stale: true, details: current };
  }
  if (hasDiagnosticEvent(current, event?.eventId)) {
    await setPageDiagnostics(tabId, current);
    return { accepted: false, duplicate: true, details: current };
  }
  const next = recordBlockedEvent(current, surface, event);
  await setPageDiagnostics(tabId, next);
  return { accepted: true, details: next };
}
async function addUrlCleanEvent(tabId, event, deliveryHealth) {
  const stored = await getPageDiagnostics(tabId);
  const current = recordCommunicationHealth(stored, deliveryHealth);
  if (current.session?.id !== event?.pageSessionId) {
    return { accepted: false, stale: true, details: current };
  }
  if (hasDiagnosticEvent(current, event?.eventId)) {
    await setPageDiagnostics(tabId, current);
    return { accepted: false, duplicate: true, details: current };
  }
  const next = recordUrlCleanEvent(current, event);
  await setPageDiagnostics(tabId, next);
  return { accepted: true, details: next };
}
async function addScan(tabId, pageSessionId, summary, candidates, deliveryHealth) {
  const stored = await getPageDiagnostics(tabId);
  const current = recordCommunicationHealth(stored, deliveryHealth);
  if (current.session?.id !== pageSessionId) {
    return { accepted: false, stale: true, details: current };
  }
  if (hasScanBatch(current, summary?.batchId)) {
    await setPageDiagnostics(tabId, current);
    return { accepted: false, duplicate: true, details: current };
  }
  const next = recordScan(current, summary, candidates);
  await setPageDiagnostics(tabId, next);
  return { accepted: true, details: next };
}
async function addUserIssue(tabId, issue, candidates = []) {
  const current = await getPageDiagnostics(tabId);
  if (issue?.pageSessionId && current.session?.id !== issue.pageSessionId) {
    return { accepted: false, stale: true, details: current };
  }
  const withCapture = issue?.type === "missed-visible-mix" ? recordManualCapture(current, issue.capture, candidates) : current;
  const retainedFingerprints = new Set(
    withCapture.unblockedCandidates.map((candidate) => candidate.fingerprint)
  );
  const candidateFingerprints = issue?.type === "missed-visible-mix" ? candidates.map((candidate) => candidate?.fingerprint).filter((fingerprint) => retainedFingerprints.has(fingerprint)) : [];
  const capture = issue?.capture ? {
    ...issue.capture,
    summary: {
      ...issue.capture.summary || {},
      candidatesRetained: candidateFingerprints.length
    }
  } : null;
  const next = recordUserIssue(withCapture, {
    ...issue,
    candidateFingerprints,
    capture
  });
  await setPageDiagnostics(tabId, next);
  return { accepted: true, details: next };
}
async function getPopupDiagnostics(tabId, view) {
  const details = await getPageDiagnostics(tabId);
  if (view === "popup") return summarizePage(details);
  return {
    diagnosticSchemaVersion: details.schemaVersion,
    diagnosticContext: {
      session: details.session,
      build: details.build,
      browser: details.browser,
      page: details.page,
      communication: details.communication
    },
    currentPageBlocked: details.count,
    currentPageBlockedPlacements: details.placements,
    currentPageBlockedBySurface: details.bySurface,
    currentPageBlockedByListId: details.byListId,
    currentPageBlockedItems: getBlockedEvents(details),
    currentPageUrlCleanEvents: getUrlCleanEvents(details),
    currentPageDiagnosticEvents: details.events,
    currentPageUnblockedCandidates: details.unblockedCandidates,
    currentPageUserIssues: details.userIssues,
    currentPageScanHealth: details.scanHealth,
    currentPageRetention: details.retention
  };
}
function forgetTabDiagnostics(tabId) {
  return clearPageDiagnostics(tabId);
}
function clearAllDiagnostics() {
  return clearAllPageDiagnostics();
}

// src/features/diagnostics/core/pageIdentity.js
function canonicalizeDiagnosticPageUrl(value) {
  return parseYouTubePage(value)?.href || "";
}

// src/features/diagnostics/background/manualCapture.js
var RESPONSE_LIMIT_BYTES = 18e4;
var RESPONSE_STATUSES = /* @__PURE__ */ new Set(["captured", "empty", "stale"]);
var CAPTURE_SEND_TIMEOUT_MS = 3e3;
function encodedBytes(value) {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).byteLength;
  } catch (_error) {
    return Number.POSITIVE_INFINITY;
  }
}
function matchesExpectedPageUrl(value, request) {
  return canonicalizeDiagnosticPageUrl(value) === canonicalizeDiagnosticPageUrl(request.expectedPageUrl);
}
function staleResult() {
  return { accepted: false, stale: true, captureStatus: "stale" };
}
function getSessionId(state) {
  return state?.diagnosticContext?.session?.id || "";
}
function findCaptureIssue(state, requestId) {
  return state?.currentPageUserIssues?.find((issue) => issue?.type === "missed-visible-mix" && issue.capture?.requestId === requestId);
}
function inspectRequestState(state, request) {
  if (getSessionId(state) !== request.expectedPageSessionId || !matchesExpectedPageUrl(
    state?.diagnosticContext?.page?.url,
    request
  )) {
    return staleResult();
  }
  if (findCaptureIssue(state, request.requestId)) {
    return {
      accepted: false,
      duplicate: true,
      captureStatus: "duplicate"
    };
  }
  return { ready: true };
}
function isValidCaptureResponse(response, request) {
  if (!response || typeof response !== "object" || response.schemaVersion !== 2 || response.requestId !== request.requestId || response.pageSessionId !== request.expectedPageSessionId || !matchesExpectedPageUrl(response.page?.url, request) || !RESPONSE_STATUSES.has(response.status) || !Array.isArray(response.candidates) || response.candidates.length > 20 || encodedBytes(response) > RESPONSE_LIMIT_BYTES) {
    return false;
  }
  return response.candidates.every((candidate) => candidate && typeof candidate === "object" && typeof candidate.fingerprint === "string" && candidate.fingerprint.length > 0 && candidate.fingerprint.length <= 1e3);
}
function createFailedCapture(request, status, error = "") {
  return {
    schemaVersion: 2,
    requestId: request.requestId,
    status,
    capturedAt: (/* @__PURE__ */ new Date()).toISOString(),
    page: null,
    summary: {
      candidatesCaptured: 0,
      candidatesRetained: 0
    },
    error: String(error || "").slice(0, 300)
  };
}
function withTimeout(task, timeoutMs) {
  let timerId;
  const timeout = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(`Content capture timed out after ${timeoutMs} ms.`));
    }, timeoutMs);
  });
  return Promise.race([Promise.resolve().then(task), timeout]).finally(() => clearTimeout(timerId));
}
async function requestContentCapture(tabId, request, dependencies) {
  const getTab = dependencies.getTab || ((id) => chrome.tabs.get(id));
  const sendMessage = dependencies.sendMessage || ((id, message, options) => chrome.tabs.sendMessage(id, message, options));
  const timeoutMs = Number.isFinite(dependencies.sendTimeoutMs) ? Math.max(1, dependencies.sendTimeoutMs) : CAPTURE_SEND_TIMEOUT_MS;
  let tab;
  try {
    tab = await getTab(tabId);
  } catch (error) {
    return {
      captureStatus: "unavailable",
      capture: createFailedCapture(request, "unavailable", error?.message),
      candidates: []
    };
  }
  if (!matchesExpectedPageUrl(tab?.url, request)) return staleResult();
  let response;
  try {
    response = await withTimeout(() => sendMessage(tabId, {
      type: "capture-visible-mix-evidence",
      schemaVersion: 2,
      requestId: request.requestId,
      expectedPageSessionId: request.expectedPageSessionId,
      expectedPageUrl: request.expectedPageUrl
    }, { frameId: 0 }), timeoutMs);
  } catch (error) {
    return {
      captureStatus: "unavailable",
      capture: createFailedCapture(request, "unavailable", error?.message),
      candidates: []
    };
  }
  if (response?.status === "stale") return staleResult();
  if (!isValidCaptureResponse(response, request)) {
    return {
      captureStatus: "invalid-response",
      capture: createFailedCapture(
        request,
        "invalid-response",
        "Content capture response failed validation."
      ),
      candidates: []
    };
  }
  const safeResponse = sanitizeDiagnosticValue(response);
  return {
    captureStatus: safeResponse.status,
    capture: {
      schemaVersion: safeResponse.schemaVersion,
      requestId: safeResponse.requestId,
      status: safeResponse.status,
      capturedAt: safeResponse.capturedAt,
      page: safeResponse.page,
      summary: safeResponse.summary
    },
    candidates: safeResponse.candidates
  };
}
async function persistCapture(tabId, request, attempt, addIssue) {
  const issue = {
    id: `issue-${Date.now()}-${request.requestId}`.slice(0, 240),
    type: "missed-visible-mix",
    targetEventId: "",
    pageSessionId: request.expectedPageSessionId,
    createdAt: request.createdAt,
    capture: sanitizeDiagnosticValue(attempt.capture)
  };
  const persisted = await addIssue(
    tabId,
    issue,
    sanitizeDiagnosticValue(attempt.candidates || [])
  );
  return { ...persisted, captureStatus: attempt.captureStatus };
}
async function commitCapture(tabId, request, attempt, dependencies) {
  const getDiagnostics = dependencies.getDiagnostics || getPopupDiagnostics;
  const addIssue = dependencies.addIssue || addUserIssue;
  const current = await getDiagnostics(tabId);
  const inspection = inspectRequestState(current, request);
  if (!inspection.ready) return inspection;
  if (attempt.stale) return staleResult();
  return persistCapture(tabId, request, attempt, addIssue);
}
function reconcileResult(result, state, request, tab) {
  if (getSessionId(state) !== request.expectedPageSessionId || !matchesExpectedPageUrl(
    state?.diagnosticContext?.page?.url,
    request
  ) || !matchesExpectedPageUrl(tab?.url, request)) {
    return staleResult();
  }
  if ((result.accepted || result.duplicate) && !findCaptureIssue(state, request.requestId)) {
    return staleResult();
  }
  return result;
}
async function captureMissedMixIssue(tabId, request, dependencies = {}) {
  const runMutation = dependencies.runMutation;
  const getState = dependencies.getState;
  const getDiagnostics = dependencies.getDiagnostics || getPopupDiagnostics;
  if (typeof runMutation !== "function" || typeof getState !== "function") {
    throw new TypeError("Manual capture requires queue and state adapters.");
  }
  let result = await runMutation(async () => {
    const current = await getDiagnostics(tabId);
    return inspectRequestState(current, request);
  });
  if (result.ready) {
    const attempt = await requestContentCapture(tabId, request, dependencies);
    result = await runMutation(() => commitCapture(tabId, request, attempt, dependencies));
  }
  const state = await getState();
  const getTab = dependencies.getTab || ((id) => chrome.tabs.get(id));
  let tab = null;
  try {
    tab = await getTab(tabId);
  } catch (_error) {
    tab = null;
  }
  return {
    ...reconcileResult(result, state, request, tab),
    state
  };
}

// src/features/blocking-settings/core/model.js
var BLOCKING_PREFERENCES_KEY = "blockingPreferences";
var STRICT_BLOCKING_RULES = Object.freeze({
  recommendations: true,
  search: true,
  watchSidebar: true,
  endScreen: true,
  cleanMixLinks: true,
  hidePlaylistCards: false
});
var PAUSED_BLOCKING_RULES = Object.freeze(
  Object.fromEntries(Object.keys(STRICT_BLOCKING_RULES).map((key) => [key, false]))
);
var LINKS_ONLY_BLOCKING_RULES = Object.freeze({
  ...PAUSED_BLOCKING_RULES,
  cleanMixLinks: true
});
function readBlockingRulePatch(value) {
  const patch = {};
  for (const key of Object.keys(STRICT_BLOCKING_RULES)) {
    if (typeof value?.[key] === "boolean") patch[key] = value[key];
  }
  return patch;
}
function normalizeBlockingRules(value) {
  return { ...STRICT_BLOCKING_RULES, ...readBlockingRulePatch(value) };
}
function sameBlockingRules(first, second) {
  return Object.keys(STRICT_BLOCKING_RULES).every((key) => first[key] === second[key]);
}
function getBlockingPreset(rules) {
  if (sameBlockingRules(rules, STRICT_BLOCKING_RULES)) return "strict";
  if (sameBlockingRules(rules, LINKS_ONLY_BLOCKING_RULES)) return "links";
  return "custom";
}
function getCustomRules(value) {
  const rules = readBlockingRulePatch(value);
  if (Object.keys(rules).length !== Object.keys(STRICT_BLOCKING_RULES).length) return null;
  return getBlockingPreset(rules) === "custom" ? rules : null;
}
function getPresetRules(preset, preferences) {
  if (preset === "strict") return STRICT_BLOCKING_RULES;
  if (preset === "links") return LINKS_ONLY_BLOCKING_RULES;
  if (preset === "custom") {
    return getCustomRules(preferences.rules) || getCustomRules(preferences.customRules);
  }
  return null;
}

// src/features/blocking-settings/core/pause.js
var BLOCKING_PAUSE_DURATION = 15 * 60 * 1e3;
var PAUSED_UNTIL_RESUMED = -1;
function getActivePause(value, now = Date.now()) {
  if (value === PAUSED_UNTIL_RESUMED) return value;
  return Number.isSafeInteger(value) && value > now && value <= now + BLOCKING_PAUSE_DURATION ? value : 0;
}

// src/platform/chrome/managedSettings.js
async function getForceInstalledState() {
  if (false) return false;
  const info = await chrome.management.getSelf();
  return info.installType === "admin" && info.mayDisable === false;
}
async function getManagedBlockingPolicy() {
  if (false) return {};
  return chrome.storage.managed.get(["lockBlockingSettings", "blockingRules"]);
}

// src/shared/async/keyedQueue.js
function createKeyedQueue() {
  const queues = /* @__PURE__ */ new Map();
  function run(key, task) {
    const previous = queues.get(key) || Promise.resolve();
    const next = previous.catch(() => {
    }).then(task);
    queues.set(key, next);
    const cleanUp = () => {
      if (queues.get(key) === next) queues.delete(key);
    };
    next.then(cleanUp, cleanUp);
    return next;
  }
  function wait(key) {
    return queues.get(key)?.catch(() => {
    }) || Promise.resolve();
  }
  function waitAll() {
    return Promise.all(
      Array.from(queues.values(), (operation) => operation.catch(() => {
      }))
    );
  }
  return { run, wait, waitAll };
}

// src/features/blocking-settings/background/runtime.js
var queue = createKeyedQueue();
function savePreferences(preferences) {
  return chrome.storage.local.set({ [BLOCKING_PREFERENCES_KEY]: preferences });
}
async function readState() {
  const [stored, forceInstalled] = await Promise.all([
    chrome.storage.local.get(BLOCKING_PREFERENCES_KEY),
    getForceInstalledState()
  ]);
  const managed = forceInstalled ? await getManagedBlockingPolicy() : {};
  const original = stored[BLOCKING_PREFERENCES_KEY];
  const preferences = {
    rules: normalizeBlockingRules(original?.rules),
    lockOnForceInstall: original?.lockOnForceInstall === true
  };
  const custom = getCustomRules(original?.customRules);
  if (custom) preferences.customRules = custom;
  if (forceInstalled && preferences.lockOnForceInstall && managed.lockBlockingSettings !== false) {
    preferences.frozenRules = normalizeBlockingRules(original?.frozenRules || preferences.rules);
  }
  if (!preferences.frozenRules && managed.lockBlockingSettings !== true) {
    const deadline = getActivePause(original?.pausedUntil);
    if (deadline) preferences.pausedUntil = deadline;
  }
  if (Boolean(original?.frozenRules) !== Boolean(preferences.frozenRules) || original?.pausedUntil !== preferences.pausedUntil) {
    await savePreferences(preferences);
  }
  return { preferences, forceInstalled, managed };
}
function effectiveSettings({ preferences, forceInstalled, managed }) {
  const policyLock = managed.lockBlockingSettings === true;
  return {
    rules: policyLock ? normalizeBlockingRules(managed.blockingRules) : preferences.frozenRules || preferences.rules,
    forceInstalled,
    ...!policyLock && !preferences.frozenRules && getPresetRules("custom", preferences) ? { hasCustomPreset: true } : {},
    lockOnForceInstall: preferences.lockOnForceInstall,
    lockSource: policyLock ? "policy" : preferences.frozenRules ? "prepared" : null,
    pausedUntil: preferences.pausedUntil || 0
  };
}
function getBlockingSettings() {
  return queue.run(BLOCKING_PREFERENCES_KEY, async () => effectiveSettings(await readState()));
}
function updateBlockingSettings(patch) {
  return changeSettings(patch, null);
}
function setBlockingPreset(preset) {
  if (typeof preset !== "string") return Promise.resolve({ ok: false });
  return changeSettings(null, preset);
}
function changeSettings(patch, preset) {
  return queue.run(BLOCKING_PREFERENCES_KEY, async () => {
    const state = await readState();
    const settings = effectiveSettings(state);
    const changesLock = typeof patch?.lockOnForceInstall === "boolean";
    if (settings.lockSource || state.forceInstalled && changesLock) {
      return { ok: false, blockingSettings: settings };
    }
    const rules = preset === null ? { ...settings.rules, ...readBlockingRulePatch(patch?.rules) } : getPresetRules(preset, state.preferences);
    if (!rules) return { ok: false, blockingSettings: settings };
    const next = {
      ...state.preferences,
      rules,
      lockOnForceInstall: changesLock ? patch.lockOnForceInstall : settings.lockOnForceInstall
    };
    const custom = getCustomRules(rules) || getCustomRules(settings.rules);
    if (custom) next.customRules = custom;
    if (next.lockOnForceInstall !== settings.lockOnForceInstall || !sameBlockingRules(next.rules, settings.rules)) {
      await savePreferences(next);
    }
    return {
      ok: true,
      blockingSettings: effectiveSettings({ ...state, preferences: next })
    };
  });
}
function setBlockingPaused(paused, untilResumed = false) {
  return queue.run(BLOCKING_PREFERENCES_KEY, async () => {
    const state = await readState();
    const settings = effectiveSettings(state);
    if (settings.lockSource) return { ok: false, blockingSettings: settings };
    if (Boolean(settings.pausedUntil) !== paused) {
      if (paused) {
        state.preferences.pausedUntil = untilResumed ? PAUSED_UNTIL_RESUMED : Date.now() + BLOCKING_PAUSE_DURATION;
      } else {
        delete state.preferences.pausedUntil;
      }
      await savePreferences(state.preferences);
    }
    return { ok: true, blockingSettings: effectiveSettings(state) };
  });
}

// src/features/stats/core/model.js
var DEFAULT_STATS = {
  totalBlocked: 0,
  blockedBySurface: {
    recommendations: 0,
    search: 0,
    watchSidebar: 0,
    endScreen: 0
  },
  urlsCleaned: 0
};
var DEFAULT_SETTINGS = {
  showBadge: false,
  showDetailedCounters: true,
  theme: "system"
};
function normalizeStats(stats) {
  return {
    ...DEFAULT_STATS,
    ...stats || {},
    blockedBySurface: {
      ...DEFAULT_STATS.blockedBySurface,
      ...stats?.blockedBySurface || {}
    }
  };
}
function normalizeSettings(settings) {
  return {
    ...DEFAULT_SETTINGS,
    ...settings || {}
  };
}
function incrementBlockedStat(stats, surface) {
  const next = normalizeStats(stats);
  const safeSurface = Object.hasOwn(next.blockedBySurface, surface) ? surface : "recommendations";
  next.totalBlocked += 1;
  next.blockedBySurface[safeSurface] += 1;
  return next;
}
function incrementUrlStat(stats) {
  const next = normalizeStats(stats);
  next.urlsCleaned += 1;
  return next;
}

// src/features/stats/background/runtime.js
var writeQueue2 = Promise.resolve();
async function getStoredState() {
  const stored = await chrome.storage.local.get(["stats", "settings"]);
  return {
    stats: normalizeStats(stored.stats),
    settings: normalizeSettings(stored.settings)
  };
}
function updateStats(updater) {
  writeQueue2 = writeQueue2.catch(() => {
  }).then(async () => {
    const { stats } = await getStoredState();
    const next = updater(stats);
    await chrome.storage.local.set({ stats: next });
    return next;
  });
  return writeQueue2;
}
function recordBlockedStat(surface) {
  return updateStats((stats) => incrementBlockedStat(stats, surface));
}
function recordUrlCleanedStat() {
  return updateStats(incrementUrlStat);
}
async function updateSettings(nextSettings) {
  writeQueue2 = writeQueue2.catch(() => {
  }).then(async () => {
    const { settings } = await getStoredState();
    const normalized = normalizeSettings({
      ...settings,
      ...nextSettings || {}
    });
    await chrome.storage.local.set({ settings: normalized });
    return normalized;
  });
  return writeQueue2;
}
function resetStats() {
  writeQueue2 = writeQueue2.catch(() => {
  }).then(async () => {
    const stats = normalizeStats();
    await chrome.storage.local.set({ stats });
    return stats;
  });
  return writeQueue2;
}
function initializeStoredState() {
  writeQueue2 = writeQueue2.catch(() => {
  }).then(async () => {
    const state = await getStoredState();
    await chrome.storage.local.set(state);
    return state;
  });
  return writeQueue2;
}
async function updateBadge(tabId, count, savedSettings) {
  if (!tabId) return;
  const settings = savedSettings || (await getStoredState()).settings;
  if (!settings.showBadge || count === 0) {
    await chrome.action.setBadgeText({ tabId, text: "" });
    return;
  }
  await chrome.action.setBadgeBackgroundColor({ tabId, color: "#cc0000" });
  await chrome.action.setBadgeText({ tabId, text: String(count) });
}
function clearBadge(tabId) {
  if (!tabId) return Promise.resolve();
  return chrome.action.setBadgeText({ tabId, text: "" });
}

// src/features/uninstall-feedback/background/runtime.js
var FEEDBACK_URL = "https://molodchyk.com/youtube-mix-blocker/uninstall/";
async function configureUninstallFeedback() {
  const url = new URL(FEEDBACK_URL);
  url.searchParams.set("source", "chrome");
  url.searchParams.set("version", chrome.runtime.getManifest().version);
  url.searchParams.set("lang", chrome.i18n.getUILanguage());
  await chrome.runtime.setUninstallURL(url.toString());
}

// src/app/background/messageValidation.js
var surfaces = /* @__PURE__ */ new Set([
  "recommendations",
  "search",
  "watchSidebar",
  "endScreen"
]);
var issueTypes = /* @__PURE__ */ new Set(["incorrectly-blocked", "missed-visible-mix"]);
var MAX_MESSAGE_BYTES = 24e4;
function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function hasReasonableMessageSize(message) {
  try {
    return new TextEncoder().encode(JSON.stringify(message)).byteLength <= MAX_MESSAGE_BYTES;
  } catch (_error) {
    return false;
  }
}
function isAllowedContentSender(sender) {
  if (!Number.isInteger(sender.tab?.id) || (sender.frameId ?? 0) !== 0 || typeof sender.url !== "string") {
    return false;
  }
  return Boolean(canonicalizeDiagnosticPageUrl(sender.url));
}
function getOwnExtensionDocument(sender) {
  if (sender.id !== chrome.runtime.id) return null;
  try {
    const url = new URL(sender.documentUrl || sender.url || "");
    return url.protocol === "chrome-extension:" && url.hostname === chrome.runtime.id ? url : null;
  } catch (_error) {
    return null;
  }
}
function isAllowedExtensionPageSender(sender) {
  return (sender.frameId ?? 0) === 0 && getOwnExtensionDocument(sender)?.href === `chrome-extension://${chrome.runtime.id}/popup/popup.html`;
}
function isAllowedBlockingOptionsSender(sender) {
  return (sender.frameId ?? 0) === 0 && getOwnExtensionDocument(sender)?.pathname === "/options/options.html";
}
function hasMessageIdentity(message) {
  return typeof message.messageId === "string" && message.messageId.length > 0 && message.messageId.length <= 120;
}
function isValidContentMessage(message) {
  if (!isPlainObject(message) || !hasMessageIdentity(message)) return false;
  if (message.type === "page-changed") {
    return isPlainObject(message.diagnostics) && message.diagnostics.schemaVersion === 2 && typeof message.diagnostics.session?.id === "string" && message.diagnostics.session.id.length <= 120;
  }
  if (message.type === "mix-blocked") {
    return surfaces.has(message.surface) && isPlainObject(message.details) && typeof message.details.eventId === "string" && typeof message.details.pageSessionId === "string";
  }
  if (message.type === "diagnostic-scan") {
    return typeof message.pageSessionId === "string" && message.pageSessionId.length <= 120 && isPlainObject(message.summary) && Array.isArray(message.candidates) && message.candidates.length <= 100;
  }
  if (message.type === "mix-url-cleaned") {
    return isPlainObject(message.details) && typeof message.details.eventId === "string" && typeof message.details.pageSessionId === "string";
  }
  return false;
}
function normalizeSettingsPatch(settings) {
  const patch = {};
  if (typeof settings?.showBadge === "boolean") {
    patch.showBadge = settings.showBadge;
  }
  if (typeof settings?.showDetailedCounters === "boolean") {
    patch.showDetailedCounters = settings.showDetailedCounters;
  }
  if (["system", "light", "dark"].includes(settings?.theme)) {
    patch.theme = settings.theme;
  }
  return patch;
}
function isValidIssue(issue) {
  if (!isPlainObject(issue) || !issueTypes.has(issue.type)) return false;
  if (typeof issue.pageSessionId !== "string" || issue.pageSessionId.length === 0 || issue.pageSessionId.length > 120) {
    return false;
  }
  if (issue.type === "incorrectly-blocked") {
    return typeof issue.targetEventId === "string" && issue.targetEventId.length > 0 && issue.targetEventId.length <= 240;
  }
  return true;
}
function isValidManualCaptureRequest(message) {
  return isPlainObject(message) && message.type === "capture-missed-visible-mix" && Number.isInteger(message.tabId) && typeof message.requestId === "string" && message.requestId.length > 0 && message.requestId.length <= 120 && typeof message.expectedPageSessionId === "string" && message.expectedPageSessionId.length > 0 && message.expectedPageSessionId.length <= 120 && typeof message.expectedPageUrl === "string" && message.expectedPageUrl.length > 0 && message.expectedPageUrl.length <= 1e3 && Boolean(canonicalizeDiagnosticPageUrl(message.expectedPageUrl)) && typeof message.createdAt === "string" && message.createdAt.length > 0 && message.createdAt.length <= 40 && Number.isFinite(Date.parse(message.createdAt));
}

// src/app/background/liveUpdates.js
var portsByTab = /* @__PURE__ */ new Map();
function removePort(port) {
  for (const [tabId, ports] of portsByTab) {
    ports.delete(port);
    if (ports.size === 0) portsByTab.delete(tabId);
  }
}
function registerLiveUpdates() {
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== "popup-live" || !isAllowedExtensionPageSender(port.sender)) {
      port.disconnect();
      return;
    }
    port.onMessage.addListener((message) => {
      if (!isPlainObject(message) || message.type !== "subscribe-stats" || !Number.isInteger(message.tabId)) {
        return;
      }
      removePort(port);
      const ports = portsByTab.get(message.tabId) || /* @__PURE__ */ new Set();
      ports.add(port);
      portsByTab.set(message.tabId, ports);
    });
    port.onDisconnect.addListener(() => removePort(port));
  });
}
async function broadcastLiveState(tabId, getState) {
  const ports = portsByTab.get(tabId);
  if (!ports?.size) return;
  const message = {
    type: "stats-changed",
    tabId,
    ...await getState(tabId, false)
  };
  for (const port of [...ports]) {
    try {
      port.postMessage(message);
    } catch (_error) {
      removePort(port);
    }
  }
}

// src/app/background/refreshBadges.js
async function refreshBadges(settings, activeTabId) {
  let tabIds;
  try {
    const tabs = await chrome.tabs.query({ url: YOUTUBE_HOSTS });
    tabIds = tabs.filter((tab) => tab.status !== "loading" || !settings.showBadge).map((tab) => tab.id).filter(Number.isInteger);
  } catch {
    tabIds = activeTabId ? [activeTabId] : [];
  }
  const counts = settings.showBadge ? await getTabCounts(tabIds) : /* @__PURE__ */ new Map();
  await Promise.allSettled(tabIds.map((id) => updateBadge(id, counts.get(id) || 0, settings)));
}

// src/app/background/messageRouter.js
var tabQueue = createKeyedQueue();
var mutationQueue = createKeyedQueue();
var processedMessageIds = /* @__PURE__ */ new Map();
function rememberMessage(tabId, messageId) {
  const ids2 = processedMessageIds.get(tabId) || [];
  ids2.push(messageId);
  processedMessageIds.set(tabId, ids2.slice(-200));
}
function wasProcessed(tabId, messageId) {
  return processedMessageIds.get(tabId)?.includes(messageId) || false;
}
function forgetProcessedMessages(tabId) {
  processedMessageIds.delete(tabId);
}
function queueTabMutation(tabId, task) {
  return mutationQueue.run("all", () => tabQueue.run(tabId, task));
}
async function queueContentMessage(tabId, message, task) {
  return queueTabMutation(tabId, async () => {
    if (wasProcessed(tabId, message.messageId)) {
      return { ok: true, duplicate: true };
    }
    const response = await task();
    rememberMessage(tabId, message.messageId);
    return response;
  });
}
async function getPopupState(tabId, waitForQueue = true, view) {
  if (waitForQueue) {
    await mutationQueue.wait("all");
    if (tabId) await tabQueue.wait(tabId);
  }
  const [state, diagnostics] = await Promise.all([
    getStoredState(),
    getPopupDiagnostics(tabId, view)
  ]);
  return { ...state, ...diagnostics };
}
function broadcast(tabId) {
  return broadcastLiveState(tabId, (id) => getPopupState(id, false, "popup"));
}
function handleBlockingSettingsMessage(message, sender) {
  if (message.type === "get-blocking-rules" && isAllowedContentSender(sender)) {
    return getBlockingSettings().then(({ rules, pausedUntil }) => ({ ok: true, rules, pausedUntil }));
  }
  if (message.type === "get-blocking-settings" && (isAllowedBlockingOptionsSender(sender) || isAllowedExtensionPageSender(sender))) {
    return getBlockingSettings().then((blockingSettings) => ({ ok: true, blockingSettings }));
  }
  if (message.type === "set-blocking-preset" && (isAllowedExtensionPageSender(sender) || isAllowedBlockingOptionsSender(sender)) && ["strict", "links", "custom"].includes(message.preset)) {
    return setBlockingPreset(message.preset);
  }
  if (message.type === "set-blocking-paused" && isAllowedExtensionPageSender(sender) && typeof message.paused === "boolean" && (message.untilResumed === void 0 || typeof message.untilResumed === "boolean")) {
    return setBlockingPaused(message.paused, message.untilResumed);
  }
  if (message.type === "update-blocking-settings" && isAllowedBlockingOptionsSender(sender) && isPlainObject(message.patch)) {
    return updateBlockingSettings(message.patch);
  }
  return null;
}
function handleContentMessage(message, sender) {
  if (!isAllowedContentSender(sender) || !isValidContentMessage(message)) {
    return null;
  }
  const tabId = sender.tab.id;
  if (message.type === "page-changed") {
    return queueContentMessage(tabId, message, async () => {
      const result = await initializeTabDiagnostics(tabId, message.diagnostics);
      await clearBadge(tabId);
      await broadcast(tabId);
      return { ok: true, accepted: result.accepted };
    });
  }
  if (message.type === "mix-blocked") {
    return queueContentMessage(tabId, message, async () => {
      const result = await addBlockedEvent(
        tabId,
        message.surface,
        message.details,
        message.deliveryHealth
      );
      if (result.accepted && message.details.result?.firstReportForPageKey) {
        await recordBlockedStat(message.surface);
      }
      if (result.accepted) {
        await updateBadge(tabId, result.details.count);
        await broadcast(tabId);
      }
      return { ok: true, accepted: result.accepted, stale: result.stale };
    });
  }
  if (message.type === "diagnostic-scan") {
    return queueContentMessage(tabId, message, async () => {
      const result = await addScan(
        tabId,
        message.pageSessionId,
        message.summary,
        message.candidates,
        message.deliveryHealth
      );
      return { ok: true, accepted: result.accepted, stale: result.stale };
    });
  }
  if (message.type === "mix-url-cleaned") {
    return queueContentMessage(tabId, message, async () => {
      const result = await addUrlCleanEvent(
        tabId,
        message.details,
        message.deliveryHealth
      );
      if (result.accepted) {
        await recordUrlCleanedStat();
        await broadcast(tabId);
      }
      return { ok: true, accepted: result.accepted, stale: result.stale };
    });
  }
  return null;
}
async function handleExtensionMessage(message, sender) {
  if (!isAllowedExtensionPageSender(sender)) return null;
  const tabId = Number.isInteger(message.tabId) ? message.tabId : null;
  const replyState = () => getPopupState(tabId, true, message.view);
  if (message.type === "get-stats") {
    return { ok: true, ...await replyState() };
  }
  if (message.type === "update-settings" && isPlainObject(message.settings)) {
    await mutationQueue.run("all", async () => {
      const patch = normalizeSettingsPatch(message.settings);
      const settings = await updateSettings(patch);
      if ("showBadge" in patch) await refreshBadges(settings, tabId);
      if (tabId) await broadcast(tabId);
    });
    return { ok: true, ...await replyState() };
  }
  if (message.type === "mark-diagnostic-issue" && tabId && message.issue?.type === "incorrectly-blocked" && isValidIssue(message.issue)) {
    const result = await queueTabMutation(tabId, async () => {
      const result2 = await addUserIssue(tabId, message.issue);
      if (result2.accepted) await broadcast(tabId);
      return result2;
    });
    return { ok: result.accepted, stale: result.stale, ...await replyState() };
  }
  if (isValidManualCaptureRequest(message)) {
    const result = await captureMissedMixIssue(tabId, message, {
      runMutation: (task) => queueTabMutation(tabId, task),
      getState: () => getPopupState(tabId)
    });
    const state = result.state || {};
    return {
      ok: Boolean(result.accepted || result.duplicate),
      captureStatus: result.captureStatus,
      stale: Boolean(result.stale),
      ...state
    };
  }
  if (message.type === "reset-stats") {
    const tabIds = await mutationQueue.run("all", async () => {
      const affected = await clearAllDiagnostics();
      if (tabId && !affected.includes(tabId)) affected.push(tabId);
      await resetStats();
      await Promise.all(affected.map(clearBadge));
      return affected;
    });
    await Promise.allSettled(tabIds.map((tabId2) => chrome.tabs.sendMessage(tabId2, { type: "reset-page-diagnostics" })));
    await Promise.all(tabIds.map(broadcast));
    return { ok: true, ...await replyState() };
  }
  return null;
}
function registerMessageRouter() {
  registerLiveUpdates();
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!isPlainObject(message) || typeof message.type !== "string" || !hasReasonableMessageSize(message)) {
      return false;
    }
    const operation = handleBlockingSettingsMessage(message, sender) || handleContentMessage(message, sender) || handleExtensionMessage(message, sender);
    Promise.resolve(operation).then((response) => sendResponse(response || { ok: false })).catch((error) => sendResponse({
      ok: false,
      error: String(error?.message || error).slice(0, 300)
    }));
    return true;
  });
}

// src/app/background/index.js
if (true) {
  configureUninstallFeedback().catch(() => {
  });
}
registerMessageRouter();
listenForMobileAccess(chrome);
chrome.runtime.onInstalled.addListener(() => {
  getBlockingSettings().catch(() => {
  });
  initializeStoredState().catch(() => {
  });
});
chrome.tabs.onRemoved.addListener((tabId) => {
  queueTabMutation(tabId, async () => {
    forgetProcessedMessages(tabId);
    await forgetTabDiagnostics(tabId);
  }).catch(() => {
  });
});
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status !== "loading") return;
  queueTabMutation(tabId, () => clearBadge(tabId)).catch(() => {
  });
});
