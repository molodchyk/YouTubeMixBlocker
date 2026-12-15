// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  addCoalescedRoot,
  takeConnectedRoots
} from "./rootQueue.js";

function createBatchHealth() {
  return {
    mutationBatches: 0,
    mutationsObserved: 0,
    rootsQueued: 0,
    rootsCoalesced: 0,
    rootsSkipped: 0,
    rootsScanned: 0,
    rootsDisconnected: 0,
    rootsIrrelevantAtFlush: 0
  };
}

export function observePageChanges(onElementsAdded, options = {}) {
  const pendingRoots = new Set();
  const normalizeRoot = options.normalizeRoot || (root => root);
  const isRelevantRoot = options.isRelevantRoot || (() => true);
  let scanScheduled = false;
  let scanTimer = null;
  let batchHealth = createBatchHealth();

  function takeBatch() {
    const queuedCount = pendingRoots.size;
    const connectedRoots = takeConnectedRoots(pendingRoots);
    const roots = connectedRoots.filter(root => isRelevantRoot(root));

    if (batchHealth.mutationsObserved > 0) {
      batchHealth.mutationBatches += 1;
    }
    batchHealth.rootsDisconnected += queuedCount - connectedRoots.length;
    batchHealth.rootsIrrelevantAtFlush +=
      connectedRoots.length - roots.length;
    batchHealth.rootsScanned = roots.length;
    const health = batchHealth;
    batchHealth = createBatchHealth();
    return { roots, health };
  }

  function flushScan() {
    scanScheduled = false;
    scanTimer = null;
    const { roots, health } = takeBatch();
    onElementsAdded(roots, health);
  }

  function ensureScanScheduled() {
    if (scanScheduled) return;
    scanScheduled = true;
    scanTimer = window.setTimeout(flushScan, 100);
  }

  function scheduleScan(rawRoot, context = {}) {
    ensureScanScheduled();
    const root = normalizeRoot(rawRoot, context);
    if (!root || !isRelevantRoot(root, {
      ...context,
      target: rawRoot
    })) {
      batchHealth.rootsSkipped += 1;
      return;
    }

    const result = addCoalescedRoot(pendingRoots, root);
    if (result.added) batchHealth.rootsQueued += 1;
    if (result.covered || result.removed) {
      batchHealth.rootsCoalesced += Number(result.covered) + result.removed;
    }
  }

  const observer = new MutationObserver(mutations => {
    batchHealth.mutationsObserved += mutations.length;

    for (const mutation of mutations) {
      // An existing card can lose its only marker without gaining a new node.
      // Ask for the affected card only. A removal from a feed can span thousands of links.
      if (mutation.removedNodes?.length && options.removalRoot) {
        const root = options.removalRoot(mutation.target);
        if (root) scheduleScan(root, { mutationType: mutation.type });
      }

      if (
        mutation.type === "attributes" &&
        mutation.target?.nodeType === Node.ELEMENT_NODE
      ) {
        scheduleScan(mutation.target, {
          mutationType: mutation.type,
          attributeName: mutation.attributeName || ""
        });
      }

      for (const node of mutation.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          scheduleScan(node, { mutationType: mutation.type });
        }
      }
    }

    if (mutations.length > 0) ensureScanScheduled();
  });

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: [
      "aria-label",
      "data-is-mix",
      "href",
      "list-type",
      "overlay-style",
      "title"
    ],
    childList: true,
    subtree: true
  });

  return {
    disconnect() {
      observer.disconnect();
      if (scanTimer) window.clearTimeout(scanTimer);
      scanTimer = null;
      scanScheduled = false;
      pendingRoots.clear();
      batchHealth = createBatchHealth();
    },
    resetPending() {
      if (scanTimer) window.clearTimeout(scanTimer);
      scanTimer = null;
      scanScheduled = false;
      return takeBatch().health;
    }
  };
}

export function watchNavigation(onNavigation, cleanHistoryUrl) {
  const originalPushState = history.pushState;
  const originalReplaceState = history.replaceState;

  function cleanArgs(args, method) {
    if (args.length < 3) return args;

    const cleanedUrl = cleanHistoryUrl(args[2], method);
    if (cleanedUrl === args[2]) return args;

    const nextArgs = Array.from(args);
    nextArgs[2] = cleanedUrl;
    return nextArgs;
  }

  history.pushState = function () {
    const result = originalPushState.apply(this, cleanArgs(arguments, "pushState"));
    onNavigation("history.pushState");
    return result;
  };

  history.replaceState = function () {
    const result = originalReplaceState.apply(
      this,
      cleanArgs(arguments, "replaceState")
    );
    onNavigation("history.replaceState");
    return result;
  };

  window.addEventListener("popstate", () => onNavigation("popstate"));
  window.addEventListener("hashchange", () => onNavigation("hashchange"));
  window.navigation?.addEventListener(
    "currententrychange",
    () => onNavigation("browser-navigation")
  );
  document.addEventListener(
    "yt-navigate-finish",
    () => onNavigation("yt-navigate-finish")
  );
  document.addEventListener(
    "yt-page-data-updated",
    () => onNavigation("yt-page-data-updated")
  );
}
