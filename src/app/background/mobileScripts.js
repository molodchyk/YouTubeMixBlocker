// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { MOBILE_ACCESS } from "../../platform/chrome/mobileAccess.js";
import { MOBILE_ORIGIN, parseYouTubePage } from "../../shared/youtubeSites.js";

const scripts = [
  {
    id: "ymb-mobile-images", matches: MOBILE_ACCESS.origins, persistAcrossSessions: true,
    js: ["browsing-images.js"], css: ["browsing-images.css"], runAt: "document_start"
  },
  {
    id: "ymb-mobile-content", matches: MOBILE_ACCESS.origins, persistAcrossSessions: true,
    js: ["content.js"], runAt: "document_idle"
  }
];
const ids = scripts.map(script => script.id);

// The popup can disappear while the browser is asking for permission. Let the
// worker finish the grant and attach without reloading a playing video.
async function enableCurrentDocument({ scripting, tabs }) {
  const [tab] = await tabs.query({
    active: true, lastFocusedWindow: true, url: MOBILE_ACCESS.origins
  });
  if (!Number.isInteger(tab?.id) || parseYouTubePage(tab.url)?.origin !== MOBILE_ORIGIN) return;
  const [probe] = await scripting.executeScript({
    target: { tabId: tab.id },
    func: origin => location.origin === origin && !globalThis[Symbol.for("ymb.content")],
    args: [MOBILE_ORIGIN]
  });
  // Bind both injections to the confirmed top document, never a later tab URL.
  if (!probe?.result || !probe.documentId || probe.frameId !== 0) return;
  const target = { tabId: tab.id, documentIds: [probe.documentId] };
  await scripting.insertCSS({ target, files: scripts[0].css });
  await scripting.executeScript({ target, files: scripts.flatMap(script => script.js) });
}

async function reconcile(api, attach) {
  if (!await api.permissions.contains({ permissions: MOBILE_ACCESS.permissions })) return;
  const allowed = await api.permissions.contains(MOBILE_ACCESS);
  const existing = await api.scripting.getRegisteredContentScripts({ ids });
  if (!allowed) {
    if (existing.length) {
      await api.scripting.unregisterContentScripts({ ids: existing.map(script => script.id) });
    }
    return;
  }
  const missing = scripts.filter(script => !existing.some(item => item.id === script.id));
  if (missing.length) await api.scripting.registerContentScripts(missing);
  if (attach && await api.permissions.contains(MOBILE_ACCESS)) await enableCurrentDocument(api);
}

export function listenForMobileAccess(api) {
  let pending = Promise.resolve();
  function sync(attach = false) {
    // Events can arrive separately for the API and host, or during a grant.
    pending = pending.then(() => reconcile(api, attach)).catch(() => {
      // A revoked permission or a closed tab cannot disturb the desktop scripts.
      // Subsequent permission and startup events reconcile the registrations.
    });
    return pending;
  }
  const affected = change => change?.origins?.includes(MOBILE_ACCESS.origins[0]) ||
    change?.permissions?.includes("scripting");
  api.runtime.onInstalled.addListener(() => sync());
  api.runtime.onStartup.addListener(() => sync());
  api.permissions.onAdded.addListener(change => affected(change) && sync(true));
  api.permissions.onRemoved.addListener(change => affected(change) && sync());
}
