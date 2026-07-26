// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { sendRuntimeMessage } from "../../platform/chrome/runtime.js";
import {
  startDiagnosticPageSession
} from "../../features/diagnostics/content/index.js";
import {
  isRelevantMixScanRoot,
  normalizeMixScanRoot,
  resetBlockedMixKeys,
  scanForMixes,
  installMixBlockingStyles
} from "../../features/mix-blocking/content/index.js";
import {
  cleanCurrentMixUrl,
  cleanHistoryUrl
} from "../../features/url-cleaning/content/index.js";
import {
  observePageChanges,
  watchNavigation
} from "../../features/youtube-navigation/content/index.js";
import {
  createNavigationScanGate,
  finishNavigationScan
} from "./navigationScan.js";
import { registerContentRuntimeMessages } from "./runtimeMessages.js";

let lastPageUrl = null;
let pageObserver = null;
const navigationScanGate = createNavigationScanGate();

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
  const navigationUrl = window.location.href;
  const navigation = await reportPageChanged(reason, force);
  if (!navigation.changed) return;

  try {
    await finishNavigationScan({
      isCurrentNavigation: () => (
        navigationScanGate.isCurrent(navigation.generation) &&
        navigationUrl === lastPageUrl &&
        navigationUrl === window.location.href
      ),
      cleanCurrentMixUrl,
      resetPending: () => {
        const pendingHealth = pageObserver?.resetPending() || {};
        navigationScanGate.defer(pendingHealth);
        return navigationScanGate.complete(navigation.generation) || {};
      },
      scanForMixes: health => scanForMixes(document, health)
    });
  } finally {
    navigationScanGate.complete(navigation.generation);
  }
}

console.log("MixBlocker active", window.location.href);
pageObserver = observePageChanges((roots, health) => {
  if (window.location.href !== lastPageUrl) {
    onNavigation("dom-url-change");
    return;
  }

  if (navigationScanGate.defer(health)) return;
  scanForMixes(roots, health);
}, {
  normalizeRoot: normalizeMixScanRoot,
  isRelevantRoot: isRelevantMixScanRoot
});
watchNavigation(onNavigation, cleanHistoryUrl);
installMixBlockingStyles();
registerContentRuntimeMessages({
  onReset: () => onNavigation("counter-reset", true)
});
onNavigation("initial-load");
