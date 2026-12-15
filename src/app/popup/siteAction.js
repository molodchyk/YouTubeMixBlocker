// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  checkSiteAccess, pageSessionMatches, readGrantedMobileTab, requestSiteAccess, reloadYouTubeTab
} from "../../platform/chrome/siteAccess.js";
import { parseYouTubePage } from "../../shared/youtubeSites.js";

export function connectSiteAction({ button, label, siteName, settings, getMessage, changed, close }) {
  let tab = null;
  let mobileSetting = false;
  let access = null;
  let action = "";
  let probe = null;

  function render(sessionId) {
    // A tab can retain counters from a document that no longer has a script.
    // Ask the top frame once per session, never on every counter update.
    if (access === true && sessionId && probe?.id !== sessionId) {
      const current = { id: sessionId, matches: null };
      probe = current;
      pageSessionMatches(tab, sessionId).then(matches => {
        if (probe !== current) return;
        current.matches = matches;
        changed();
      });
    } else if (!sessionId || access === false) {
      probe = null;
    }
    const ready = Boolean(sessionId) && access !== false &&
      (access === null || probe?.matches === true);
    const checking = probe?.matches === null;
    // A mobile grant can attach to the open document. Keep reload available
    // for older tabs without an active script. Never restart playback here.
    action = access === false ? "allow" :
      access && !ready && !checking && tab?.status === "complete" ? "reload" : "";
    button.hidden = !action;
    if (action) {
      siteName.textContent = mobileSetting ? "m.youtube.com" : parseYouTubePage(tab.url).hostname;
      label.textContent = getMessage(action === "allow" ? "popupAllowSite" : "popupReloadTab");
    }
    return ready;
  }

  button.addEventListener("click", async () => {
    if (button.disabled || !action) return;
    button.disabled = true;
    try {
      if (action === "allow") {
        if (await requestSiteAccess(tab, mobileSetting)) {
          if (mobileSetting) {
            tab = await readGrantedMobileTab(tab);
            mobileSetting = false;
          }
          access = true;
          changed();
        }
      } else {
        await reloadYouTubeTab(tab);
        close();
      }
    } catch {
      // The user can revoke access or close the tab while Chrome prompts.
      access = await checkSiteAccess(tab, mobileSetting);
      changed();
    } finally {
      button.disabled = false;
    }
  });

  return {
    // Permission can reveal the URL while this popup is still open. Keep the
    // status and diagnostic actions on the same verified tab as the button.
    get tab() { return tab; },
    render,
    async initialize(activeTab) {
      tab = activeTab;
      // Some browsers withhold even the URL until a site is granted. Offer a
      // named mobile permission in Settings, never infer what page is open.
      mobileSetting = Boolean(settings && Number.isInteger(tab?.id) && !tab.url);
      access = await checkSiteAccess(tab, mobileSetting);
      if (mobileSetting) {
        if (access === false) settings.prepend(button);
        else access = null;
      }
    }
  };
}
