// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { createCardSnapshot } from "./evidence.js";
import {
  getDiagnosticPage,
  queueScanDiagnostics
} from "../../diagnostics/content/index.js";
import { getTextSummary } from "../../../platform/dom/elementState.js";
import { isMixUrl } from "../core/mixUrl.js";
import { createPassiveCandidateBudget } from "./blocking/passiveBudget.js";
import {
  handleMixLink,
  restoreRecycledBlockedRenderers
} from "./blocking/blocker.js";
import { maintainHomeGrids } from "./grid/compaction.js";
import { getCurrentSurface } from "./surface.js";
import { findPotentialCard } from "./targetResolver.js";

function findPotentialUnblockedCandidates(roots, budget) {
  const selector = [
    "ytd-radio-renderer",
    "ytd-compact-radio-renderer",
    "[data-is-mix=\"true\"]",
    "[list-type=\"mix\" i]",
    "yt-collection-thumbnail-view-model",
    "yt-collections-stack",
    ".ytLockupViewModelCollectionStack2",
    "[class*=\"content-id-RD\"]",
    ".ytp-modern-videowall-still-listlabel-mix",
    ".ytp-videowall-still-listlabel-mix",
    "yt-thumbnail-overlay-bottom-panel-renderer",
    "ytd-thumbnail-overlay-bottom-panel-renderer",
    "ytd-thumbnail-overlay-side-panel-renderer"
  ].join(", ");
  const elements = new Set();
  const cards = new Set();
  const candidates = [];
  let detected = 0;

  function getSignalEvidence(element, tagName) {
    if (tagName.includes("radio-renderer")) return "renderer:radio";
    if (element.getAttribute("data-is-mix") === "true") {
      return "attribute:data-is-mix";
    }
    if (String(element.getAttribute("list-type") || "").toLowerCase() === "mix") {
      return "attribute:list-type=mix";
    }
    if (Array.from(element.classList || [])
      .some(className => className.includes("content-id-RD"))) {
      return "dom:content-id-RD";
    }
    if (tagName.includes("collection")) return "renderer:collection";
    return "label-or-overlay:mix";
  }

  roots.forEach(root => {
    if (root.matches?.(selector)) elements.add(root);
    root.querySelectorAll(selector).forEach(element => elements.add(element));
  });

  elements.forEach(element => {
    const tagName = element.tagName.toLowerCase();
    const text = getTextSummary(
      element.getAttribute("aria-label") ||
      element.getAttribute("title") ||
      element.textContent
    );
    const hasSignal = tagName.includes("radio-renderer") ||
      tagName === "yt-collection-thumbnail-view-model" ||
      tagName === "yt-collections-stack" ||
      element.getAttribute("data-is-mix") === "true" ||
      String(element.getAttribute("list-type") || "").toLowerCase() === "mix" ||
      Array.from(element.classList || [])
        .some(className => (
          className.includes("listlabel-mix") ||
          className.includes("content-id-RD") ||
          className.includes("CollectionStack")
        )) ||
      /\bmix\b/i.test(text);

    if (!hasSignal) return;

    const card = findPotentialCard(element);
    if (
      !card ||
      cards.has(card) ||
      card.closest?.("[data-mix-blocked=\"true\"]")
    ) {
      return;
    }

    const links = [
      ...(card.matches?.("a[href]") ? [card] : []),
      ...card.querySelectorAll("a[href]")
    ];
    if (links.some(link => isMixUrl(link.href, window.location.href))) return;

    cards.add(card);
    detected += 1;
    if (!budget.hasCapacity()) {
      budget.recordDrop();
      return;
    }

    const snapshot = createCardSnapshot(card, null, {
      maxDepth: 4,
      maxLinks: 8,
      maxNodes: 24
    });
    const primaryUrl = snapshot?.primaryLink?.url || "";

    const candidate = {
      fingerprint: [
        "potential",
        getCurrentSurface(),
        primaryUrl,
        snapshot?.title || text
      ].join(":"),
      outcome: "potential-mix-not-blocked",
      observedAt: new Date().toISOString(),
      surface: getCurrentSurface(),
      evidence: [
        getSignalEvidence(element, tagName),
        "url:list=RD-absent"
      ],
      card: snapshot,
      page: getDiagnosticPage()
    };
    if (budget.retain(candidate)) candidates.push(candidate);
  });

  return { candidates, detected };
}

function normalizeRoots(value) {
  const values = Array.isArray(value) ? value : [value];
  return [...new Set(values)].filter(root => (
    root?.querySelectorAll &&
    (root === document || root.isConnected !== false)
  ));
}

export function scanForMixes(rootOrRoots = document, observerHealth = {}) {
  const roots = normalizeRoots(rootOrRoots);
  if (roots.length === 0) {
    queueScanDiagnostics({ ...observerHealth, scanPasses: 0 });
    return;
  }

  const recycledRenderersRestored = restoreRecycledBlockedRenderers(roots);
  const candidateBudget = createPassiveCandidateBudget();
  const links = new Set();
  roots.forEach(root => {
    if (root.matches?.("a[href]")) links.add(root);
    root.querySelectorAll("a[href]").forEach(link => links.add(link));
  });
  const candidates = [];
  const summary = {
    ...observerHealth,
    scanPasses: 1,
    linksInspected: links.size,
    rdLinksSeen: 0,
    blocked: 0,
    alreadyBlocked: 0,
    unresolved: 0,
    potentialUnblocked: 0,
    candidateRecordsDropped: 0,
    recycledRenderersRestored
  };

  links.forEach(link => {
    const result = handleMixLink(link, {
      captureCandidate: candidateBudget.hasCapacity()
    });
    if (!result.matched) return;

    summary.rdLinksSeen++;
    if (result.removed) summary.blocked++;
    if (result.alreadyBlocked) summary.alreadyBlocked++;
    if (result.unresolved) summary.unresolved++;
    if (
      result.candidate &&
      candidateBudget.retain(result.candidate)
    ) {
      candidates.push(result.candidate);
    }
    if (result.candidateDropped) candidateBudget.recordDrop();
  });

  const potential = findPotentialUnblockedCandidates(roots, candidateBudget);
  summary.potentialUnblocked = potential.detected;
  candidates.push(...potential.candidates);
  summary.candidateRecordsDropped += candidateBudget.snapshot().dropped;
  queueScanDiagnostics(summary, candidates);

  if (summary.blocked) {
    console.log("Mixes removed in pass:", summary.blocked);
  }
  maintainHomeGrids(roots);
}
