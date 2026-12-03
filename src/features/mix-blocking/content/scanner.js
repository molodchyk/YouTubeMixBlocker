// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { createCardSnapshot } from "./evidence.js";
import { STRICT_BLOCKING_RULES } from "../../blocking-settings/core/model.js";
import {
  getDiagnosticPage,
  queueScanDiagnostics
} from "../../diagnostics/content/index.js";
import { getWatchOrPlaylistListId, PLAYLIST_LINK_SELECTOR } from "../core/mixUrl.js";
import {
  collectExplicitMixSignals,
  EXPLICIT_MIX_SIGNAL_SELECTOR
} from "./blocking/eligibility.js";
import { createPassiveCandidateBudget } from "./blocking/passiveBudget.js";
import {
  handleMixLink,
  restoreRecycledBlockedRenderers
} from "./blocking/blocker.js";
import { maintainHomeGrids } from "./grid/compaction.js";
import { getCurrentSurface, isInVideoPreview } from "./surface.js";
import { findPotentialCard } from "./targetResolver.js";

function findPotentialUnblockedCandidates(roots, budget) {
  const elements = new Set();
  const cards = new Set();
  const candidates = [];
  const surface = getCurrentSurface();
  let detected = 0;

  roots.forEach(root => {
    if (root.matches?.(EXPLICIT_MIX_SIGNAL_SELECTOR)) elements.add(root);
    root.querySelectorAll(EXPLICIT_MIX_SIGNAL_SELECTOR).forEach(element => elements.add(element));
  });

  elements.forEach(element => {
    if (isInVideoPreview(element)) return;
    const signals = collectExplicitMixSignals(element);
    if (signals.length === 0) return;

    const card = findPotentialCard(element);
    if (
      !card ||
      cards.has(card) ||
      card.closest?.("[data-mix-blocked=\"true\"]")
    ) {
      return;
    }

    const links = [
      ...(card.matches?.(PLAYLIST_LINK_SELECTOR) ? [card] : []),
      ...card.querySelectorAll(PLAYLIST_LINK_SELECTOR)
    ];
    if (links.some(link => getWatchOrPlaylistListId(
      link.getAttribute("href"), window.location.href
    ).startsWith("RD"))) return;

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
        surface,
        primaryUrl,
        snapshot.title || signals[0]
      ].join(":"),
      outcome: "potential-mix-not-blocked",
      observedAt: new Date().toISOString(),
      surface,
      evidence: [...signals, "url:list=RD-absent"],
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

export function scanForMixes(
  rootOrRoots = document,
  observerHealth = {},
  getRules = () => STRICT_BLOCKING_RULES
) {
  const roots = normalizeRoots(rootOrRoots);
  if (roots.length === 0) {
    queueScanDiagnostics({ ...observerHealth, scanPasses: 0 });
    return;
  }

  const rules = getRules();
  const recycledRenderersRestored = restoreRecycledBlockedRenderers(
    roots,
    window.location.href,
    rules
  );
  const surfaceEnabled = rules[getCurrentSurface()];
  if (!surfaceEnabled && !rules.endScreen) return;
  const candidateBudget = createPassiveCandidateBudget();
  const links = new Set();
  roots.forEach(root => {
    if (root.matches?.(PLAYLIST_LINK_SELECTOR)) links.add(root);
    root.querySelectorAll(PLAYLIST_LINK_SELECTOR).forEach(link => links.add(link));
  });
  const candidates = [];
  const summary = {
    ...observerHealth,
    scanPasses: 1,
    linksInspected: links.size,
    rdLinksSeen: 0,
    standaloneRdLinks: 0,
    blocked: 0,
    alreadyBlocked: 0,
    unresolved: 0,
    potentialUnblocked: 0,
    candidateRecordsDropped: 0,
    recycledRenderersRestored
  };

  links.forEach(link => {
    const result = handleMixLink(link, {
      captureCandidate: candidateBudget.hasCapacity(),
      rules
    });
    if (!result.matched || result.playlist) return;

    summary.rdLinksSeen++;
    if (result.standaloneRdLink) summary.standaloneRdLinks++;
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

  if (surfaceEnabled) {
    const potential = findPotentialUnblockedCandidates(roots, candidateBudget);
    summary.potentialUnblocked = potential.detected;
    candidates.push(...potential.candidates);
  }
  summary.candidateRecordsDropped += candidateBudget.snapshot().dropped;
  queueScanDiagnostics(summary, candidates);

  if (summary.blocked) {
    console.log("Mixes removed in pass:", summary.blocked);
  }
  maintainHomeGrids(roots, () => getRules().recommendations);
}
