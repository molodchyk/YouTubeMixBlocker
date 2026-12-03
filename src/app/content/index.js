// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { sendRuntimeMessage } from "../../platform/chrome/runtime.js";
import { connectAutoplayControl } from "../../features/autoplay/content/control.js";
import {
  PAUSED_BLOCKING_RULES,
  blockingSettingsChanged,
  normalizeBlockingRules,
  sameBlockingRules
} from "../../features/blocking-settings/core/model.js";
import { createPauseTimer, getActivePause } from "../../features/blocking-settings/core/pause.js";
import { startDiagnosticPageSession } from "../../features/diagnostics/content/index.js";
import {
  isRelevantMixScanRoot,
  normalizeMixScanRoot,
  resetBlockedMixKeys,
  scanForMixes,
  clearHomeGridOrder,
  maintainHomeGrids,
  setEndScreenBlockingStyleEnabled
} from "../../features/mix-blocking/content/index.js";
import {
  cleanCurrentMixUrl,
  cleanHistoryUrl
} from "../../features/url-cleaning/content/index.js";
import {
  observePageChanges,
  watchNavigation
} from "../../features/youtube-navigation/content/index.js";
import { createNavigationScanGate, finishNavigationScan } from "./navigationScan.js";
import { registerContentRuntimeMessages } from "./runtimeMessages.js";

let lastPageUrl = null;
let pageObserver = null;
let configuredRules;
let appliedRules;
let pausedUntil = 0;
let rulesRequest = 0;
const navigationScanGate = createNavigationScanGate();
const syncAutoplay = connectAutoplayControl();
const getRules = () => (
  pausedUntil && getActivePause(pausedUntil) ? PAUSED_BLOCKING_RULES : configuredRules
);
const schedulePauseEnd = createPauseTimer(applyBlockingRules);

function reportPageChanged(reason, force = false) {
  if (!force && window.location.href === lastPageUrl) {
    return Promise.resolve({ changed: false, generation: 0 });
  }

  const generation = navigationScanGate.begin();
  pageObserver?.resetPending();
  lastPageUrl = window.location.href;
  resetBlockedMixKeys();
  return sendRuntimeMessage({
    type: "page-changed",
    diagnostics: startDiagnosticPageSession(reason)
  }).then(() => ({ changed: true, generation }));
}

async function onNavigation(reason = "navigation", force = false) {
  syncAutoplay();
  const navigationUrl = window.location.href;
  const navigation = await reportPageChanged(reason, force);
  if (!navigation.changed) return;

  const isCurrentNavigation = () => (
    navigationScanGate.isCurrent(navigation.generation) &&
    navigationUrl === lastPageUrl &&
    navigationUrl === window.location.href
  );
  try {
    await finishNavigationScan({
      isCurrentNavigation,
      cleanCurrentMixUrl: () => cleanCurrentMixUrl(
        () => getRules().cleanMixLinks && isCurrentNavigation()
      ),
      resetPending: () => {
        const pendingHealth = pageObserver?.resetPending() || {};
        navigationScanGate.defer(pendingHealth);
        return navigationScanGate.complete(navigation.generation) || {};
      },
      scanForMixes: health => scanForMixes(document, health, getRules)
    });
  } finally {
    navigationScanGate.complete(navigation.generation);
  }
}

function start() {
  console.log("MixBlocker active", window.location.href);
  pageObserver = observePageChanges((roots, health) => {
    if (window.location.href !== lastPageUrl) {
      onNavigation("dom-url-change");
      return;
    }

    syncAutoplay();
    if (navigationScanGate.defer(health)) return;
    scanForMixes(roots, health, getRules);
  }, {
    normalizeRoot: normalizeMixScanRoot,
    isRelevantRoot: isRelevantMixScanRoot
  });
  watchNavigation(onNavigation, (url, method) => (
    getRules().cleanMixLinks ? cleanHistoryUrl(url, method) : url
  ));
  registerContentRuntimeMessages({
    onReset: () => onNavigation("counter-reset", true)
  });
  window.addEventListener("resize", () => maintainHomeGrids(document, () => getRules().recommendations));
  onNavigation("initial-load");
}

function applyBlockingRules() {
  pausedUntil = getActivePause(pausedUntil);
  schedulePauseEnd(pausedUntil);
  const previous = appliedRules;
  const rules = getRules();
  if (previous && sameBlockingRules(previous, rules)) return;

  appliedRules = rules;
  setEndScreenBlockingStyleEnabled(rules.endScreen);
  if (!previous) return start();

  if (!rules.recommendations) clearHomeGridOrder();
  if (!navigationScanGate.defer()) scanForMixes(document, {}, getRules);
}

async function refreshRules() {
  const revision = ++rulesRequest;
  const response = await chrome.runtime.sendMessage({ type: "get-blocking-rules" })
    .catch(() => null);
  if (revision !== rulesRequest || (!response?.ok && configuredRules)) return;

  configuredRules = normalizeBlockingRules(response?.rules);
  pausedUntil = response?.pausedUntil;
  applyBlockingRules();
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (blockingSettingsChanged(changes, area)) refreshRules();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && pausedUntil) applyBlockingRules();
});
refreshRules();
