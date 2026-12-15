// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk
(() => {
  // src/platform/chrome/runtime.js
  var STORE_EXTENSION_ID = "hcjmmaealhemocjdjfajldoneaidkaga";
  var deliveryHealth = {
    attempts: 0,
    failures: 0,
    lastAttemptAt: "",
    lastSuccessAt: "",
    lastErrorAt: "",
    lastError: ""
  };
  function createMessageId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
  function wait(delay) {
    return new Promise((resolve) => window.setTimeout(resolve, delay));
  }
  function getDeliveryHealth() {
    return { ...deliveryHealth };
  }
  async function sendRuntimeMessage(message, retries = 1) {
    if (!globalThis.chrome?.runtime?.id) {
      return { ok: false, error: "runtime-unavailable" };
    }
    const envelope = {
      ...message,
      messageId: message.messageId || createMessageId()
    };
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      deliveryHealth.attempts += 1;
      deliveryHealth.lastAttemptAt = (/* @__PURE__ */ new Date()).toISOString();
      envelope.deliveryHealth = getDeliveryHealth();
      try {
        const response = await chrome.runtime.sendMessage(envelope);
        deliveryHealth.lastSuccessAt = (/* @__PURE__ */ new Date()).toISOString();
        deliveryHealth.lastError = "";
        return response || { ok: true };
      } catch (error) {
        deliveryHealth.failures += 1;
        deliveryHealth.lastErrorAt = (/* @__PURE__ */ new Date()).toISOString();
        deliveryHealth.lastError = String(error?.message || error).slice(0, 300);
        if (attempt < retries) await wait(120 * (attempt + 1));
      }
    }
    console.warn("YouTube Mix Blocker message delivery failed", {
      type: message.type,
      error: deliveryHealth.lastError
    });
    return { ok: false, error: deliveryHealth.lastError };
  }
  function getRuntimeBuild() {
    const manifest = chrome.runtime.getManifest();
    return {
      version: manifest.version || "",
      versionName: manifest.version_name || manifest.version || "",
      distribution: chrome.runtime.id === STORE_EXTENSION_ID ? "chrome-web-store" : "unpacked-or-other"
    };
  }
  function getUILanguage() {
    return String(
      chrome.i18n?.getUILanguage ? chrome.i18n.getUILanguage() : navigator.language || ""
    );
  }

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
  function isYouTubeLink(url) {
    return isYouTubePage(url) || !url.username && !url.password && !url.port && url.hostname === "youtube.com" && (url.protocol === "https:" || url.protocol === "http:");
  }

  // src/platform/chrome/mobileAccess.js
  var MOBILE_ACCESS = {
    origins: [MOBILE_ORIGIN + "/*"],
    permissions: ["scripting"]
  };
  function claimDocumentPart(part, world = globalThis) {
    const marker = /* @__PURE__ */ Symbol.for("ymb." + part);
    if (!parseYouTubePage(world.location?.href) || world[marker]) return false;
    world[marker] = true;
    return true;
  }

  // src/platform/chrome/localPreference.js
  function watchLocalPreference(key, onChange, onError) {
    let receivedChange = false;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !Object.hasOwn(changes, key)) return;
      receivedChange = true;
      onChange(changes[key].newValue);
    });
    chrome.storage.local.get(key).then((values) => {
      if (!receivedChange) onChange(values[key]);
    }, () => {
      if (!receivedChange) onError?.();
    });
  }

  // src/features/autoplay/preferences.js
  var AUTOPLAY_OFF_KEY = "keepAutoplayOff";
  var isAutoplayOff = (value) => value === true;

  // src/features/autoplay/content/control.js
  var DESKTOP_SWITCH = "#movie_player button.ytp-autonav-toggle";
  var MOBILE_SWITCH = "#player-container-id ytm-watch-player-controls player-autonav-toggle > button.ytwAutonavToggleButtonHost";
  function standaloneVideoId(url) {
    const { pathname, searchParams } = new URL(url);
    return pathname === "/watch" && !searchParams.has("list") ? searchParams.get("v") || "" : "";
  }
  function connectAutoplayControl() {
    const mobile = new URL(window.location.href).origin === MOBILE_ORIGIN;
    const selector = mobile ? MOBILE_SWITCH : DESKTOP_SWITCH;
    const stateAttribute = mobile ? "aria-pressed" : "aria-checked";
    let enabled = false;
    let lastUrl;
    let videoId = "";
    let button;
    let indicator;
    let attempted = false;
    const observer = new MutationObserver(apply);
    function watchButton(nextButton) {
      observer.disconnect();
      button = nextButton;
      indicator = mobile || button?.matches("[aria-checked]") ? button : button?.querySelector(".ytp-autonav-toggle-button");
      attempted = false;
      if (!button) return;
      observer.observe(button, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [stateAttribute, "aria-disabled", "aria-label", "disabled", "style"]
      });
    }
    function apply() {
      if (!enabled) return;
      const url = window.location.href;
      if (url !== lastUrl) {
        lastUrl = url;
        const currentVideo = standaloneVideoId(url);
        if (currentVideo !== videoId) {
          videoId = currentVideo;
          watchButton(null);
        }
      }
      if (!videoId) return;
      if (!indicator?.isConnected) watchButton(document.querySelector(selector));
      if (indicator?.getAttribute(stateAttribute) !== "true") {
        attempted = false;
        return;
      }
      if (attempted || mobile && !button.matches(MOBILE_SWITCH) || !button.hasAttribute("aria-label") || button.matches(":disabled, [aria-disabled='true']") || !button.getClientRects().length) return;
      attempted = true;
      button.click();
    }
    watchLocalPreference(AUTOPLAY_OFF_KEY, (value) => {
      enabled = isAutoplayOff(value);
      if (enabled) apply();
      else watchButton(null);
    });
    return apply;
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
  function blockingSettingsChanged(changes, area) {
    return area === "local" && Object.hasOwn(changes, BLOCKING_PREFERENCES_KEY) || area === "managed" && (Object.hasOwn(changes, "blockingRules") || Object.hasOwn(changes, "lockBlockingSettings"));
  }

  // src/features/blocking-settings/core/pause.js
  var BLOCKING_PAUSE_DURATION = 15 * 60 * 1e3;
  var PAUSED_UNTIL_RESUMED = -1;
  function getActivePause(value, now = Date.now()) {
    if (value === PAUSED_UNTIL_RESUMED) return value;
    return Number.isSafeInteger(value) && value > now && value <= now + BLOCKING_PAUSE_DURATION ? value : 0;
  }
  function createPauseTimer(onEnd) {
    let timer;
    return (deadline) => {
      clearTimeout(timer);
      const now = Date.now();
      const activeDeadline = getActivePause(deadline, now);
      if (activeDeadline > 0) timer = setTimeout(onEnd, activeDeadline - now);
    };
  }

  // src/features/diagnostics/content/session.js
  var DIAGNOSTIC_SCHEMA_VERSION = 2;
  var pageState = {
    sessionId: "",
    startedAt: "",
    navigationSequence: 0,
    eventSequence: 0,
    scanSequence: 0
  };
  var pendingScan = {
    summary: null,
    candidates: /* @__PURE__ */ new Map(),
    timer: null,
    pageSessionId: "",
    droppedCandidateRecords: 0
  };
  var MAX_PENDING_CANDIDATES = 100;
  var MAX_FULL_CANDIDATES_PER_BATCH = 20;
  var MAX_SCAN_MESSAGE_BYTES = 18e4;
  function createId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
  function getBrowser() {
    const userAgentData = navigator.userAgentData;
    return {
      userAgent: String(navigator.userAgent || "").slice(0, 500),
      platform: String(
        userAgentData?.platform || navigator.platform || ""
      ).slice(0, 120),
      mobile: Boolean(userAgentData?.mobile),
      brands: Array.isArray(userAgentData?.brands) ? userAgentData.brands.slice(0, 8).map((brand) => ({
        brand: String(brand.brand || "").slice(0, 80),
        version: String(brand.version || "").slice(0, 40)
      })) : []
    };
  }
  function getRoute() {
    if (window.location.pathname === "/") return "home";
    if (window.location.pathname === "/results") return "search";
    if (window.location.pathname === "/watch") return "watch";
    if (window.location.pathname.startsWith("/shorts/")) return "shorts";
    return "other";
  }
  function getDiagnosticPage() {
    return {
      url: String(window.location.href).slice(0, 1e3),
      title: String(document.title || "").slice(0, 240),
      route: getRoute(),
      pathname: String(window.location.pathname || "").slice(0, 300),
      documentLanguage: String(document.documentElement.lang || "").slice(0, 40),
      uiLanguage: getUILanguage().slice(0, 40),
      readyState: document.readyState,
      viewport: {
        width: Math.round(window.innerWidth || 0),
        height: Math.round(window.innerHeight || 0),
        devicePixelRatio: Number(window.devicePixelRatio || 1)
      }
    };
  }
  function startDiagnosticPageSession(reason) {
    if (pendingScan.timer) window.clearTimeout(pendingScan.timer);
    pendingScan.summary = null;
    pendingScan.candidates.clear();
    pendingScan.timer = null;
    pendingScan.pageSessionId = "";
    pendingScan.droppedCandidateRecords = 0;
    pageState.sessionId = createId();
    pageState.startedAt = (/* @__PURE__ */ new Date()).toISOString();
    pageState.navigationSequence += 1;
    pageState.eventSequence = 0;
    pageState.scanSequence = 0;
    return {
      schemaVersion: DIAGNOSTIC_SCHEMA_VERSION,
      session: {
        id: pageState.sessionId,
        startedAt: pageState.startedAt,
        navigationSequence: pageState.navigationSequence,
        reason: String(reason || "navigation").slice(0, 80)
      },
      build: getRuntimeBuild(),
      browser: getBrowser(),
      page: getDiagnosticPage(),
      communication: getDeliveryHealth()
    };
  }
  function getDiagnosticEventMeta(type) {
    pageState.eventSequence += 1;
    return {
      schemaVersion: DIAGNOSTIC_SCHEMA_VERSION,
      eventId: `${pageState.sessionId}:${pageState.eventSequence}`,
      sequence: pageState.eventSequence,
      type,
      observedAt: (/* @__PURE__ */ new Date()).toISOString(),
      pageSessionId: pageState.sessionId,
      page: getDiagnosticPage()
    };
  }
  function getDiagnosticSessionId() {
    return pageState.sessionId;
  }
  function mergeScanSummary(current, next) {
    const merged = current || {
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
      lastScanAt: ""
    };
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
      merged[key] += Number(next?.[key]) || 0;
    }
    merged.lastScanAt = (/* @__PURE__ */ new Date()).toISOString();
    return merged;
  }
  function compactCandidate(candidate) {
    return {
      fingerprint: candidate.fingerprint,
      outcome: candidate.outcome,
      reason: candidate.reason,
      observedAt: candidate.observedAt,
      surface: candidate.surface,
      evidence: candidate.evidence,
      evidenceCompacted: true
    };
  }
  function createCandidateBatch(candidates) {
    const output = [];
    let bytes = 2;
    let fullCount = 0;
    let compacted = 0;
    candidates.forEach((candidate) => {
      let value = candidate;
      let serialized = JSON.stringify(value);
      if (fullCount >= MAX_FULL_CANDIDATES_PER_BATCH || bytes + serialized.length > MAX_SCAN_MESSAGE_BYTES) {
        value = compactCandidate(candidate);
        serialized = JSON.stringify(value);
        compacted += 1;
      } else {
        fullCount += 1;
      }
      output.push(value);
      bytes += serialized.length + 1;
    });
    return { output, compacted };
  }
  function flushScan() {
    pendingScan.timer = null;
    if (!pendingScan.summary) return;
    const batch = createCandidateBatch(
      Array.from(pendingScan.candidates.values())
    );
    pendingScan.summary.candidateRecordsDropped += pendingScan.droppedCandidateRecords;
    pendingScan.summary.candidateEvidenceCompacted += batch.compacted;
    pageState.scanSequence += 1;
    pendingScan.summary.batchId = `${pendingScan.pageSessionId}:scan:${pageState.scanSequence}`;
    sendRuntimeMessage({
      type: "diagnostic-scan",
      pageSessionId: pendingScan.pageSessionId,
      summary: pendingScan.summary,
      candidates: batch.output
    });
    pendingScan.summary = null;
    pendingScan.candidates.clear();
    pendingScan.pageSessionId = "";
    pendingScan.droppedCandidateRecords = 0;
  }
  function queueScanDiagnostics(summary, candidates = []) {
    pendingScan.summary = mergeScanSummary(pendingScan.summary, summary);
    pendingScan.pageSessionId = pageState.sessionId;
    candidates.forEach((candidate) => {
      const key = candidate.fingerprint || candidate.url || JSON.stringify(candidate);
      if (pendingScan.candidates.has(key) || pendingScan.candidates.size < MAX_PENDING_CANDIDATES) {
        pendingScan.candidates.set(key, candidate);
      } else {
        pendingScan.droppedCandidateRecords += 1;
      }
    });
    if (!pendingScan.timer) {
      pendingScan.timer = window.setTimeout(flushScan, 500);
    }
  }

  // src/features/mix-blocking/core/mixUrl.js
  var PLAYLIST_LINK_SELECTOR = "a[href*='list='], a[href*='%']";
  var MUSIC_PLAYLIST_PREFIX = "RDCLAK5uy_";
  var NO_LIST = Object.freeze({ listId: "", isMix: false });
  function isMixListId(listId, startRadio = false) {
    return Boolean(listId?.startsWith("RD") && (startRadio || !listId.startsWith(MUSIC_PLAYLIST_PREFIX)));
  }
  function classifyList(url) {
    const listId = url.searchParams.get("list") || "";
    const isMix = isMixListId(listId, url.searchParams.get("start_radio") === "1");
    return { listId, isMix };
  }
  function getWatchOrPlaylistLink(value, baseUrl) {
    if (typeof value !== "string" || !value.split("#", 1)[0].includes("?")) return NO_LIST;
    try {
      const url = new URL(value, baseUrl);
      if (!isYouTubeLink(url) || !["/watch", "/playlist"].includes(url.pathname)) return NO_LIST;
      return classifyList(url);
    } catch (_error) {
      return NO_LIST;
    }
  }
  function getMixListId(value, baseUrl) {
    try {
      const { listId, isMix } = getWatchOrPlaylistLink(value, baseUrl || DESKTOP_ORIGIN);
      return isMix ? listId : "";
    } catch (_error) {
      return "";
    }
  }
  function isMixUrl(value, baseUrl) {
    return Boolean(getMixListId(value, baseUrl));
  }
  function getMixKey(value, baseUrl) {
    try {
      const url = new URL(value, baseUrl);
      const videoId = url.searchParams.get("v") || "";
      const listId = url.searchParams.get("list") || "";
      return `${videoId}|${listId}`;
    } catch (_error) {
      return String(value);
    }
  }
  function getMixUrlDetails(value, baseUrl) {
    try {
      const url = new URL(value, baseUrl);
      return {
        videoId: url.searchParams.get("v") || "",
        listId: url.searchParams.get("list") || "",
        startRadio: url.searchParams.get("start_radio") === "1"
      };
    } catch (_error) {
      return {
        videoId: "",
        listId: getMixListId(value, baseUrl),
        startRadio: /[?&]start_radio=1(?:&|$)/.test(String(value))
      };
    }
  }
  function getCleanMixUrl(value, baseUrl) {
    if (!value) return value;
    try {
      const rawValue = String(value);
      const url = new URL(rawValue, baseUrl);
      if (!isYouTubeLink(url) || url.pathname !== "/watch" || !url.searchParams.get("v") || !classifyList(url).isMix) return value;
      url.searchParams.delete("list");
      url.searchParams.delete("start_radio");
      url.searchParams.delete("index");
      if (rawValue.startsWith("/") || rawValue.startsWith("?")) {
        return `${url.pathname}${url.search}${url.hash}`;
      }
      return url.toString();
    } catch (_error) {
      return value;
    }
  }

  // src/platform/dom/elementState.js
  function getTextSummary(value, limit = 160) {
    return String(value || "").replace(/\s+/g, " ").trim().slice(0, limit);
  }
  function getElementIdentity(element) {
    if (!element) return null;
    return {
      tag: element.tagName ? element.tagName.toLowerCase() : "",
      id: String(element.id || "").slice(0, 120),
      classes: Array.from(element.classList || []).slice(0, 12),
      role: String(element.getAttribute?.("role") || "").slice(0, 80)
    };
  }
  function isVisibleBox(element) {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
  }
  function getElementVisibility(element) {
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      visible: isVisibleBox(element),
      display: String(style.display || "").slice(0, 80),
      visibility: String(style.visibility || "").slice(0, 80),
      opacity: String(style.opacity || "").slice(0, 40),
      rect: {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height)
      }
    };
  }
  function getGeneralPositionInfo(element) {
    const parent = element?.parentElement;
    if (!element || !parent) return null;
    const siblings = Array.from(parent.children);
    const visibleSiblings = siblings.filter(isVisibleBox);
    const index = siblings.indexOf(element);
    const visibleIndex = visibleSiblings.indexOf(element);
    return {
      slot: index === -1 ? 0 : index + 1,
      totalSlots: siblings.length,
      visibleSlot: visibleIndex === -1 ? 0 : visibleIndex + 1,
      totalVisibleSlots: visibleSiblings.length,
      parent: getElementIdentity(parent)
    };
  }
  function getRelevantAttributes(element) {
    const attributes = {};
    for (const name of [
      "aria-label",
      "title",
      "href",
      "role",
      "data-is-mix",
      "overlay-style",
      "list-type",
      "is-playlist"
    ]) {
      const value = element.getAttribute?.(name);
      if (value) attributes[name] = String(value).slice(0, 500);
    }
    return attributes;
  }
  function getDirectText(element) {
    if (!element?.childNodes) return "";
    return getTextSummary(
      Array.from(element.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent || "").join(" ")
    );
  }
  function createStructuralSnapshot(root, maxNodes = 80, maxDepth = 6) {
    if (!root) return null;
    const nodes = [];
    const pending = [{ element: root, parent: -1, depth: 0 }];
    let truncated = false;
    while (pending.length > 0 && nodes.length < maxNodes) {
      const current = pending.shift();
      const nodeIndex = nodes.length;
      const element = current.element;
      nodes.push({
        parent: current.parent,
        depth: current.depth,
        ...getElementIdentity(element),
        attributes: getRelevantAttributes(element),
        text: getDirectText(element)
      });
      if (current.depth >= maxDepth) {
        if (element.children?.length > 0) truncated = true;
        continue;
      }
      Array.from(element.children || []).forEach((child) => {
        pending.push({
          element: child,
          parent: nodeIndex,
          depth: current.depth + 1
        });
      });
    }
    if (pending.length > 0) truncated = true;
    return {
      format: "bounded-element-tree-v1",
      capturedNodes: nodes.length,
      truncated,
      nodes
    };
  }
  function getFirstText(root, selectors) {
    for (const selector of selectors) {
      const element = root?.querySelector(selector);
      const text = getTextSummary(
        element?.getAttribute("title") || element?.getAttribute("aria-label") || element?.textContent
      );
      if (text) return text;
    }
    return "";
  }
  function getAncestorContext(element, limit = 5) {
    const ancestors = [];
    let current = element?.parentElement;
    while (current && current !== document.body && ancestors.length < limit) {
      ancestors.push(getElementIdentity(current));
      current = current.parentElement;
    }
    return ancestors;
  }
  function getCompactDomPath(element, boundary = null, limit = 7) {
    const parts = [];
    let current = element;
    while (current?.tagName && current !== boundary && current !== document.body && parts.length < limit) {
      const tag = current.tagName.toLowerCase();
      const id = current.id ? `#${String(current.id).slice(0, 60)}` : "";
      const classes = Array.from(current.classList || []).slice(0, 2).map((name) => `.${String(name).slice(0, 50)}`).join("");
      const siblings = current.parentElement ? Array.from(current.parentElement.children).filter((sibling) => sibling.tagName === current.tagName) : [];
      const position = siblings.length > 1 ? `:nth-of-type(${siblings.indexOf(current) + 1})` : "";
      parts.unshift(`${tag}${id}${classes}${position}`);
      current = current.parentElement;
    }
    if (boundary?.tagName) {
      parts.unshift(boundary.tagName.toLowerCase());
    }
    return parts.join(" > ").slice(0, 1e3);
  }

  // src/features/mix-blocking/content/evidence.js
  var TITLE_CARD_LINK_SELECTOR = [
    "a#video-title-link[href]",
    "a#video-title[href]",
    ".media-item-metadata > a[href]",
    ".compact-media-item-metadata > a[href]",
    "h3 a[href]",
    "a.ytLockupMetadataViewModelTitle[href]",
    "a.yt-lockup-metadata-view-model__title[href]"
  ].join(", ");
  var THUMBNAIL_CARD_LINK_SELECTOR = [
    "a#thumbnail[href]",
    "a.media-item-thumbnail-container[href]",
    "a.compact-media-item-image[href]",
    "a.ytLockupViewModelContentImage[href]",
    "a.yt-lockup-view-model__content-image[href]"
  ].join(", ");
  function getPrimaryCardLink(card) {
    if (card?.matches?.("a[href]")) return card;
    for (const selector of [
      TITLE_CARD_LINK_SELECTOR,
      THUMBNAIL_CARD_LINK_SELECTOR,
      'a[href*="/watch?v="]'
    ]) {
      const link = card?.querySelector(selector);
      if (link) return link;
    }
    return null;
  }
  function getCardLinkKind(link, primaryLink) {
    if (!link) return "unknown";
    if (link === primaryLink) return "primary";
    if (link.matches?.(TITLE_CARD_LINK_SELECTOR)) return "title";
    if (link.matches?.(THUMBNAIL_CARD_LINK_SELECTOR)) return "thumbnail";
    return "secondary";
  }
  function getCandidateRole(link, card, primaryLink, triggerLink) {
    if (!link || !card) return "unknown";
    if (link === triggerLink && link === primaryLink) return "selected-primary";
    const kind = getCardLinkKind(link, primaryLink);
    if (link === triggerLink) {
      return ["title", "thumbnail"].includes(kind) ? kind : "selected-secondary";
    }
    if (kind === "primary") return "primary-fallback";
    if (kind !== "unknown") return kind;
    return "secondary";
  }
  function getLinkSnapshot(link, card, primaryLink, triggerLink = null) {
    const details = getMixUrlDetails(link.href, window.location.href);
    return {
      ...getElementIdentity(link),
      url: String(link.href || "").slice(0, 1e3),
      text: getTextSummary(link.textContent),
      ariaLabel: getTextSummary(link.getAttribute("aria-label")),
      title: getTextSummary(link.getAttribute("title")),
      ...details,
      relationToCard: getCandidateRole(link, card, primaryLink, triggerLink),
      visibility: getElementVisibility(link),
      position: getGeneralPositionInfo(link),
      domPath: getCompactDomPath(link, card)
    };
  }
  function getCardBadges(card) {
    const badges = [];
    const selector = [
      "ytd-badge-supported-renderer",
      ".radioBottomOverlayText",
      ".badge-shape-wiz__text",
      ".ytBadgeShapeText",
      '[class*="BadgeShapeText"]',
      "yt-thumbnail-overlay-bottom-panel-renderer",
      "ytd-thumbnail-overlay-bottom-panel-renderer",
      "ytd-thumbnail-overlay-side-panel-renderer",
      '[class*="listlabel"]'
    ].join(", ");
    card?.querySelectorAll(selector).forEach((element) => {
      const text = getTextSummary(
        element.getAttribute("aria-label") || element.getAttribute("title") || element.textContent
      );
      if (text && !badges.includes(text) && badges.length < 12) {
        badges.push(text);
      }
    });
    return badges;
  }
  function createCardSnapshot(card, triggerLink, options = {}) {
    if (!card) return null;
    const maxLinks = Math.max(1, Number(options.maxLinks) || 16);
    const maxNodes = Math.max(1, Number(options.maxNodes) || 80);
    const maxDepth = Math.max(1, Number(options.maxDepth) || 6);
    const primaryLink = getPrimaryCardLink(card);
    const links = [
      ...card.matches?.("a[href]") ? [card] : [],
      ...card.querySelectorAll("a[href]")
    ];
    const primaryDetails = primaryLink ? getMixUrlDetails(primaryLink.href, window.location.href) : {};
    return {
      identity: getElementIdentity(card),
      visibility: getElementVisibility(card),
      position: getGeneralPositionInfo(card),
      title: getFirstText(card, [
        "#video-title",
        "#video-title-link",
        ".media-item-headline",
        ".compact-media-item-headline",
        "h3",
        ".yt-lockup-metadata-view-model__title",
        '[class*="title"]'
      ]),
      channel: getFirstText(card, [
        "ytd-channel-name",
        ".ytmBadgeAndBylineRendererItemByline",
        "#channel-name",
        ".ytd-channel-name",
        ".yt-content-metadata-view-model__metadata-row",
        '[class*="byline"]'
      ]),
      primaryLink: primaryLink ? getLinkSnapshot(primaryLink, card, primaryLink) : null,
      primaryVideoId: primaryDetails.videoId || "",
      badges: getCardBadges(card),
      text: getTextSummary(card.textContent),
      links: links.slice(0, maxLinks).map((link) => getLinkSnapshot(link, card, primaryLink, triggerLink)),
      linksTotal: links.length,
      linksTruncated: links.length > maxLinks,
      triggerLinkIndex: links.indexOf(triggerLink),
      ancestors: getAncestorContext(card),
      structure: createStructuralSnapshot(card, maxNodes, maxDepth)
    };
  }

  // src/features/mix-blocking/content/styles.js
  var STYLE_ID = "youtube-mix-blocker-player-styles";
  function setEndScreenBlockingStyleEnabled(enabled) {
    const installed = document.getElementById(STYLE_ID);
    if (installed) {
      installed.disabled = !enabled;
      return;
    }
    if (!enabled) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
    #movie_player a.ytp-modern-videowall-still[data-mix-blocked="true"],
    #movie_player a.ytp-videowall-still[data-mix-blocked="true"] {
      display: none !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
  `;
    document.documentElement.append(style);
  }
  function withMixBlockingStyleDisabled(callback) {
    const style = document.getElementById(STYLE_ID);
    const wasDisabled = style?.disabled;
    if (style) style.disabled = true;
    try {
      return callback();
    } finally {
      if (style) style.disabled = wasDisabled;
    }
  }

  // src/features/mix-blocking/content/surface.js
  function isWatchPage() {
    return window.location.pathname === "/watch";
  }
  function getCurrentSurface() {
    if (window.location.pathname === "/results") return "search";
    if (isWatchPage()) return "watchSidebar";
    return "recommendations";
  }
  function findEndScreenSuggestion(element) {
    return element?.closest(
      "a.ytp-modern-videowall-still, a.ytp-videowall-still"
    ) || null;
  }
  function isInVideoPreview(element) {
    return Boolean(element.closest("ytd-video-preview, ytd-video-preview-loader"));
  }
  function isInPlaybackQueue(element) {
    return Boolean(element.closest?.(
      "ytd-playlist-panel-renderer, .ytp-playlist-menu, ytm-playlist-panel-renderer, ytm-playlist-panel-video-renderer, ytm-playlist-video-renderer"
    ));
  }
  function getLinkSurface(link) {
    return findEndScreenSuggestion(link) ? "endScreen" : getCurrentSurface();
  }
  function hideEndScreenSuggestion(element) {
    element.hidden = true;
    element.setAttribute("aria-hidden", "true");
    element.removeAttribute("href");
    element.removeAttribute("target");
    element.style.setProperty("display", "none", "important");
    element.style.setProperty("visibility", "hidden", "important");
    element.style.setProperty("pointer-events", "none", "important");
  }
  function getEndScreenPositionInfo(link) {
    const suggestion = findEndScreenSuggestion(link);
    const parent = suggestion?.parentElement;
    if (!suggestion || !parent) return null;
    const selector = "a.ytp-modern-videowall-still, a.ytp-videowall-still";
    const grid = parent.closest(
      ".ytp-fullscreen-grid, .ytp-endscreen-content, .ytp-videowall, .ytp-modern-videowall"
    );
    const moviePlayer = document.getElementById("movie_player");
    const directSlots = Array.from(parent.children).filter((child) => child.matches?.(selector));
    const slots = directSlots.length > 0 ? directSlots : Array.from(parent.querySelectorAll(selector));
    const mixSlots = slots.filter((slot) => isMixUrl(
      slot.getAttribute("href") || slot.href || "",
      window.location.href
    ));
    const slotIndex = slots.indexOf(suggestion);
    const mixSlotIndex = mixSlots.indexOf(suggestion);
    if (slotIndex === -1) return null;
    const visibility = withMixBlockingStyleDisabled(() => {
      const visibleSlots = slots.filter(isVisibleBox);
      const visibleMixSlots = visibleSlots.filter((slot) => isMixUrl(
        slot.getAttribute("href") || slot.href || "",
        window.location.href
      ));
      return {
        visibleSlots,
        visibleMixSlots,
        visibleSlotIndex: visibleSlots.indexOf(suggestion),
        visibleMixSlotIndex: visibleMixSlots.indexOf(suggestion),
        slotVisible: isVisibleBox(suggestion),
        containerVisible: isVisibleBox(parent),
        gridVisible: isVisibleBox(grid || parent)
      };
    });
    return {
      slot: slotIndex + 1,
      totalSlots: slots.length,
      visibleSlot: visibility.visibleSlotIndex === -1 ? 0 : visibility.visibleSlotIndex + 1,
      totalVisibleSlots: visibility.visibleSlots.length,
      mixSlot: mixSlotIndex === -1 ? 0 : mixSlotIndex + 1,
      totalMixSlots: mixSlots.length,
      visibleMixSlot: visibility.visibleMixSlotIndex === -1 ? 0 : visibility.visibleMixSlotIndex + 1,
      totalVisibleMixSlots: visibility.visibleMixSlots.length,
      slotVisible: visibility.slotVisible,
      containerVisible: visibility.containerVisible,
      gridVisible: visibility.gridVisible,
      moviePlayerClasses: getTextSummary(moviePlayer?.className, 300)
    };
  }

  // src/features/mix-blocking/content/decisionRecord.js
  var BLOCK_RULE_VERSION = 8;
  function createBlockDecisionRecord(link, surface, target, eligibility = null) {
    const details = getMixUrlDetails(link.href, window.location.href);
    const label = getTextSummary(
      link.getAttribute("aria-label") || link.textContent
    );
    const position = surface === "endScreen" ? getEndScreenPositionInfo(link) : getGeneralPositionInfo(target.element);
    const card = createCardSnapshot(target.element, link);
    const triggerLink = getLinkSnapshot(
      link,
      target.element,
      getPrimaryCardLink(target.element),
      link
    );
    const signals = ["url:list=RD"];
    if (details.startRadio) signals.push("url:start_radio=1");
    if (surface === "endScreen") signals.push("surface:player-videowall");
    if (position) signals.push(`slot:${surface}:${position.slot}/${position.totalSlots}`);
    if (link.getAttribute("data-is-mix") === "true") {
      signals.push("attribute:data-is-mix");
    }
    if (/^mix$/i.test(label)) signals.push("label:mix");
    if (card?.badges.some((badge) => /\bmix\b/i.test(badge))) {
      signals.push("card:mix-badge");
    }
    eligibility?.explicitSignals?.forEach((signal) => {
      if (!signals.includes(signal)) signals.push(signal);
    });
    signals.push(`candidate:${triggerLink.relationToCard}`);
    if (eligibility) {
      signals.push(`candidate-kind:${eligibility.linkKind}`);
      signals.push(`candidate-visible:${eligibility.triggerVisible}`);
      signals.push(`eligibility:${eligibility.reason}`);
    }
    signals.push(`target:${target.resolution}`);
    return {
      ...getDiagnosticEventMeta("card-blocked"),
      surface,
      signals,
      pageUrl: window.location.href,
      pageTitle: document.title,
      videoId: details.videoId,
      listId: details.listId,
      position,
      label: card?.title || label,
      url: link.href,
      triggerLink,
      card,
      decision: {
        rule: "rd-playlist-url",
        ruleVersion: BLOCK_RULE_VERSION,
        targetResolution: target.resolution,
        target: getElementIdentity(target.element),
        action: target.action,
        eligibility
      }
    };
  }
  function createUnresolvedCandidate(link, surface, reason, { eligibility = null, target = null } = {}) {
    const details = getMixUrlDetails(link.href, window.location.href);
    const card = target?.element ? createCardSnapshot(target.element, link, {
      maxDepth: 4,
      maxLinks: 8,
      maxNodes: 24
    }) : null;
    const triggerLink = getLinkSnapshot(
      link,
      target?.element || null,
      target?.element ? getPrimaryCardLink(target.element) : null,
      link
    );
    return {
      fingerprint: [
        "unresolved",
        surface,
        details.videoId,
        details.listId,
        reason,
        triggerLink.domPath
      ].join(":").slice(0, 1e3),
      outcome: "unresolved-rd-link",
      reason,
      observedAt: (/* @__PURE__ */ new Date()).toISOString(),
      surface,
      page: getDiagnosticPage(),
      triggerLink,
      card,
      eligibility,
      decision: target ? {
        rule: "rd-playlist-url",
        ruleVersion: BLOCK_RULE_VERSION,
        targetResolution: target.resolution,
        target: getElementIdentity(target.element),
        action: "not-applied"
      } : null,
      evidence: [
        "url:list=RD",
        ...details.startRadio ? ["url:start_radio=1"] : [],
        ...eligibility?.explicitSignals || [],
        ...eligibility ? [
          `candidate:${eligibility.linkKind}`,
          `candidate-visible:${eligibility.triggerVisible}`,
          `eligibility:${eligibility.reason}`
        ] : []
      ],
      ancestors: getAncestorContext(link)
    };
  }

  // src/features/mix-blocking/content/renderers.js
  var RADIO_RENDERERS = [
    "ytd-radio-renderer",
    "ytd-compact-radio-renderer",
    "ytm-radio-renderer",
    "ytm-compact-radio-renderer"
  ].join(", ");
  var MOBILE_VIDEO_RENDERERS = [
    "ytm-video-with-context-renderer",
    "ytm-compact-video-renderer",
    "ytm-video-renderer"
  ].join(", ");
  var PLAYLIST_RENDERER_SELECTOR = [
    "ytd-playlist-renderer",
    "ytd-grid-playlist-renderer",
    "ytd-compact-playlist-renderer",
    "ytm-playlist-renderer",
    "ytm-compact-playlist-renderer"
  ].join(", ");
  var CARD_RENDERERS = [
    "yt-lockup-view-model",
    "ytm-lockup-view-model",
    RADIO_RENDERERS,
    MOBILE_VIDEO_RENDERERS,
    PLAYLIST_RENDERER_SELECTOR,
    "ytd-video-renderer",
    "ytd-compact-video-renderer",
    "ytd-grid-video-renderer"
  ].join(", ");
  var MOBILE_RADIO_OVERLAY = ".radioBottomOverlayHost";

  // src/features/mix-blocking/content/blocking/searchVideo.js
  var confirmed = /* @__PURE__ */ new WeakMap();
  function forgetSearchVideo(element) {
    confirmed.delete(element);
  }
  function isRadioLinkedSearchVideo(element, link, { videoId, listId }, remember) {
    if (!element?.matches?.("ytd-video-renderer")) return false;
    const previous = confirmed.get(element);
    if (!videoId || listId !== "RD" + videoId) {
      if (remember) forgetSearchVideo(element);
      return false;
    }
    const channel = element.querySelector("ytd-channel-name");
    const title = element.querySelector("a#video-title[href]");
    const thumbnail = element.querySelector("ytd-thumbnail a#thumbnail[href]");
    if (channel && title && thumbnail && title !== thumbnail && [title, thumbnail].every((action) => {
      const details = getMixUrlDetails(action.href);
      return details.videoId === videoId && details.listId === listId;
    })) {
      if (remember && !(previous?.videoId === videoId && previous.nodes.has(channel) && previous.nodes.has(title) && previous.nodes.has(thumbnail))) {
        confirmed.set(element, { videoId, nodes: new WeakSet([channel, title, thumbnail]) });
      }
      return true;
    }
    if (channel && (!title || !thumbnail) && link === (title || thumbnail) && previous?.videoId === videoId && previous.nodes.has(channel) && previous.nodes.has(link)) {
      return true;
    }
    if (remember) forgetSearchVideo(element);
    return false;
  }

  // src/features/mix-blocking/content/blocking/eligibility.js
  var RD_MARKER_SELECTOR = '[class*="content-id-RD"]:not([class*="content-id-' + MUSIC_PLAYLIST_PREFIX + '"])';
  var EXPLICIT_ATTRIBUTE_SELECTORS = [
    ["attribute:data-is-mix", '[data-is-mix="true"]'],
    ["attribute:list-type=mix", '[list-type="mix" i]'],
    ["dom:content-id-RD", RD_MARKER_SELECTOR],
    ["overlay:mix", '[class*="listlabel-mix"]'],
    ["renderer:radio", RADIO_RENDERERS],
    ["overlay:mobile-radio", MOBILE_RADIO_OVERLAY]
  ];
  var SYSTEM_MIX_LABEL_SELECTOR = [
    "yt-collections-stack",
    '[class*="listlabel"]',
    ".ytBadgeShapeText",
    '[class*="BadgeShapeText"]',
    "yt-thumbnail-overlay-bottom-panel-renderer",
    "ytd-thumbnail-overlay-bottom-panel-renderer",
    "ytd-thumbnail-overlay-side-panel-renderer"
  ].join(", ");
  var VIDEO_LINK_SELECTOR = TITLE_CARD_LINK_SELECTOR + ", " + THUMBNAIL_CARD_LINK_SELECTOR;
  var EXPLICIT_MIX_SIGNAL_SELECTOR = [
    ...EXPLICIT_ATTRIBUTE_SELECTORS.map(([, selector]) => selector),
    SYSTEM_MIX_LABEL_SELECTOR
  ].join(", ");
  var PRIMARY_ACTION_KINDS = /* @__PURE__ */ new Set(["primary", "title", "thumbnail"]);
  var COLLECTION_THUMBNAIL_SELECTOR = "yt-collection-thumbnail-view-model, yt-collections-stack, .ytLockupViewModelCollectionStack2";
  var VIDEO_THUMBNAIL_SIGNALS = [
    ["thumbnail:single-video", "yt-thumbnail-view-model"],
    ["thumbnail:video-duration", 'ytd-thumbnail-overlay-time-status-renderer[overlay-style="DEFAULT" i]'],
    ["thumbnail:live-or-upcoming", 'ytd-thumbnail-overlay-time-status-renderer:is([overlay-style="LIVE" i], [overlay-style="UPCOMING" i])']
  ];
  function isPreviouslyHandledMix({
    blockedMixKey = "",
    currentMixKey = "",
    rendererMarked = false,
    rendererReported = false
  } = {}) {
    return rendererMarked && rendererReported && (!blockedMixKey || blockedMixKey === currentMixKey);
  }
  function matchesOrContains(element, selector) {
    return Boolean(
      element?.matches?.(selector) || element?.querySelector?.(selector)
    );
  }
  function hasExactSystemMixLabel(element) {
    const labels = [
      ...element?.matches?.(SYSTEM_MIX_LABEL_SELECTOR) ? [element] : [],
      ...Array.from(element?.querySelectorAll?.(SYSTEM_MIX_LABEL_SELECTOR) || [])
    ];
    return labels.some((label) => {
      const text = getTextSummary(
        label.getAttribute?.("aria-label") || label.getAttribute?.("title") || label.textContent
      );
      return /^(?:my\s+)?mix(?:\s*(?:[-–—:·|]|\d).*)?$/i.test(text);
    });
  }
  function collectExplicitMixSignals(element) {
    const signals = EXPLICIT_ATTRIBUTE_SELECTORS.filter(([, selector]) => matchesOrContains(element, selector)).map(([signal]) => signal);
    if (hasExactSystemMixLabel(element)) signals.push("label:system-mix");
    return signals;
  }
  function collectStandaloneVideoSignals(element, radioLink, { remember = false } = {}) {
    if (element?.matches?.(MOBILE_VIDEO_RENDERERS)) return ["renderer:mobile-video"];
    if (matchesOrContains(element, COLLECTION_THUMBNAIL_SELECTOR)) {
      if (remember) forgetSearchVideo(element);
      return [];
    }
    const signals = VIDEO_THUMBNAIL_SIGNALS.filter(([, selector]) => matchesOrContains(element, selector)).map(([signal]) => signal);
    const radio = getMixUrlDetails(radioLink.href);
    const radioVideoId = radio.videoId;
    if (!signals.length && isRadioLinkedSearchVideo(element, radioLink, radio, remember)) {
      signals.push("renderer:single-search-video");
    }
    if (radioVideoId && Array.from(element.querySelectorAll(VIDEO_LINK_SELECTOR)).some((link) => {
      if (link === radioLink) return false;
      const { videoId, listId } = getMixUrlDetails(link.href);
      return videoId === radioVideoId && !listId;
    })) {
      signals.push("link:standalone-video-action");
    }
    return signals;
  }
  function evaluateBlockEligibility({
    directTarget = false,
    explicitSignals = [],
    standaloneSignals = [],
    linkKind = "secondary",
    triggerVisible = false
  } = {}) {
    const evidence = { explicitSignals, standaloneSignals, linkKind, triggerVisible };
    if (explicitSignals.length > 0) {
      return {
        ...evidence,
        eligible: true,
        reason: "explicit-mix-marker"
      };
    }
    if (directTarget) {
      return {
        ...evidence,
        eligible: true,
        reason: "direct-rd-target"
      };
    }
    if (standaloneSignals.length > 0) {
      return {
        ...evidence,
        eligible: false,
        reason: "standalone-video-with-rd-link"
      };
    }
    if (triggerVisible && PRIMARY_ACTION_KINDS.has(linkKind)) {
      return {
        ...evidence,
        eligible: true,
        reason: "visible-primary-rd-action"
      };
    }
    return {
      ...evidence,
      eligible: false,
      reason: triggerVisible ? "secondary-rd-link-without-mix-marker" : "hidden-rd-link-without-mix-marker"
    };
  }
  function getBlockEligibility(link, targetElement, { assumeTriggerVisible = false } = {}) {
    const primaryLink = getPrimaryCardLink(targetElement);
    const linkKind = getCardLinkKind(link, primaryLink);
    const triggerVisible = assumeTriggerVisible || isVisibleBox(link);
    const directTarget = link === targetElement && findEndScreenSuggestion(link) === link;
    const explicitSignals = collectExplicitMixSignals(targetElement);
    if (explicitSignals.length) forgetSearchVideo(targetElement);
    const standaloneSignals = directTarget || explicitSignals.length > 0 ? [] : collectStandaloneVideoSignals(targetElement, link, { remember: true });
    return evaluateBlockEligibility({
      directTarget,
      explicitSignals,
      standaloneSignals,
      linkKind,
      triggerVisible
    });
  }

  // src/features/mix-blocking/content/blocking/playlist.js
  var COLLECTION_CARD_SELECTOR = PLAYLIST_RENDERER_SELECTOR + ", yt-collection-thumbnail-view-model";
  function isPlaylistCardAction(link, renderer) {
    if (!renderer.matches(PLAYLIST_RENDERER_SELECTOR) && !renderer.querySelector(COLLECTION_CARD_SELECTOR)) return false;
    const kind = getCardLinkKind(link, getPrimaryCardLink(renderer));
    return ["primary", "title", "thumbnail"].includes(kind) && isVisibleBox(link);
  }

  // src/features/mix-blocking/content/blocking/state.js
  var BLOCKED_SELECTOR = '[data-mix-blocked="true"]';
  var originalStates = /* @__PURE__ */ new WeakMap();
  var END_SCREEN_ACTION = "hide-end-screen-suggestion";
  var SOFT_COLLAPSE_ACTION = "soft-collapse-renderer";
  function getAttributeState(element, name) {
    return {
      present: element.hasAttribute(name),
      value: element.getAttribute(name) || ""
    };
  }
  function getStyleState(element, name) {
    return {
      value: element.style.getPropertyValue(name),
      priority: element.style.getPropertyPriority(name)
    };
  }
  function getLinks(element) {
    return [
      ...element?.matches?.(PLAYLIST_LINK_SELECTOR) ? [element] : [],
      ...Array.from(element?.querySelectorAll?.(PLAYLIST_LINK_SELECTOR) || [])
    ];
  }
  function rememberOriginalState(element, triggerLink) {
    if (originalStates.has(element)) return;
    originalStates.set(element, {
      hidden: Boolean(element.hidden),
      attributes: {
        ariaHidden: getAttributeState(element, "aria-hidden"),
        href: getAttributeState(element, "href"),
        target: getAttributeState(element, "target")
      },
      styles: {
        display: getStyleState(element, "display"),
        pointerEvents: getStyleState(element, "pointer-events"),
        visibility: getStyleState(element, "visibility")
      },
      triggerLink
    });
  }
  function withSoftBlockTemporarilyDisabled(element, callback) {
    const state = originalStates.get(element);
    const currentHidden = Boolean(element.hidden);
    const currentDisplay = getStyleState(element, "display");
    element.hidden = state?.hidden || false;
    if (state?.styles?.display?.value) {
      element.style.setProperty(
        "display",
        state.styles.display.value,
        state.styles.display.priority || ""
      );
    } else {
      element.style.removeProperty("display");
    }
    try {
      return callback();
    } finally {
      element.hidden = currentHidden;
      if (currentDisplay.value) {
        element.style.setProperty(
          "display",
          currentDisplay.value,
          currentDisplay.priority || ""
        );
      } else {
        element.style.removeProperty("display");
      }
    }
  }
  function markRendererBlocked(element, {
    action,
    mixKey,
    surface,
    triggerLink,
    kind = "mix"
  }) {
    rememberOriginalState(element, triggerLink);
    const state = originalStates.get(element);
    state.surface = surface;
    state.triggerLink = triggerLink;
    state.kind = kind;
    element.setAttribute("data-mix-blocked", "true");
    element.setAttribute("data-ymb-block-action", action);
    element.setAttribute("data-ymb-mix-key", String(mixKey || "").slice(0, 300));
  }
  function getBlockedRendererMixKey(element) {
    return String(element?.getAttribute?.("data-ymb-mix-key") || "");
  }
  function shouldRestoreSoftRenderer(element, baseUrl) {
    if (element.getAttribute("data-ymb-block-action") !== SOFT_COLLAPSE_ACTION) {
      return false;
    }
    if (isInPlaybackQueue(element)) return true;
    const blockedMixKey = getBlockedRendererMixKey(element);
    const playlist = originalStates.get(element)?.kind === "playlist";
    const matchingLinks = getLinks(element).filter((link) => {
      const { listId, isMix } = getWatchOrPlaylistLink(link.getAttribute("href"), baseUrl);
      return listId && isMix !== playlist && getMixKey(link.href, baseUrl) === blockedMixKey;
    });
    if (matchingLinks.length === 0) return true;
    return !withSoftBlockTemporarilyDisabled(
      element,
      () => matchingLinks.some((link) => playlist ? isPlaylistCardAction(link, element) : getBlockEligibility(link, element).eligible)
    );
  }
  function shouldRestoreEndScreenSuggestion(element, baseUrl) {
    if (element.getAttribute("data-ymb-block-action") !== END_SCREEN_ACTION) {
      return false;
    }
    const href = element.getAttribute("href");
    return Boolean(href) && !getWatchOrPlaylistLink(href, baseUrl).isMix;
  }
  function restoreAttributeIfUnchanged(element, name, appliedValue, original) {
    const currentPresent = element.hasAttribute(name);
    const currentValue = element.getAttribute(name) || "";
    const stillApplied = appliedValue === null ? !currentPresent : currentPresent && currentValue === appliedValue;
    if (!stillApplied || !original) return;
    if (original.present) element.setAttribute(name, original.value);
    else element.removeAttribute(name);
  }
  function restoreStyleIfUnchanged(element, name, appliedValue, appliedPriority, original) {
    if (!original) return;
    if (element.style.getPropertyValue(name) !== appliedValue || element.style.getPropertyPriority(name) !== appliedPriority) {
      return;
    }
    if (original.value) {
      element.style.setProperty(name, original.value, original.priority || "");
    } else {
      element.style.removeProperty(name);
    }
  }
  function restoreRenderer(element) {
    const state = originalStates.get(element);
    const action = element.getAttribute("data-ymb-block-action");
    if (element.hidden) element.hidden = state?.hidden || false;
    restoreStyleIfUnchanged(
      element,
      "display",
      "none",
      "important",
      state?.styles?.display
    );
    if (action === END_SCREEN_ACTION) {
      restoreStyleIfUnchanged(
        element,
        "visibility",
        "hidden",
        "important",
        state?.styles?.visibility
      );
      restoreStyleIfUnchanged(
        element,
        "pointer-events",
        "none",
        "important",
        state?.styles?.pointerEvents
      );
      restoreAttributeIfUnchanged(
        element,
        "aria-hidden",
        "true",
        state?.attributes?.ariaHidden
      );
      restoreAttributeIfUnchanged(
        element,
        "href",
        null,
        state?.attributes?.href
      );
      restoreAttributeIfUnchanged(
        element,
        "target",
        null,
        state?.attributes?.target
      );
    }
    element.removeAttribute("data-mix-blocked");
    element.removeAttribute("data-ymb-block-action");
    element.removeAttribute("data-ymb-mix-key");
    originalStates.delete(element);
  }
  function restoreRecycledBlockedRenderers(roots, baseUrl = window.location.href, rules) {
    const blocked = /* @__PURE__ */ new Set();
    roots.forEach((root) => {
      if (root.matches?.(BLOCKED_SELECTOR)) blocked.add(root);
      root.querySelectorAll?.(BLOCKED_SELECTOR).forEach((element) => {
        blocked.add(element);
      });
    });
    let restored = 0;
    blocked.forEach((element) => {
      const state = originalStates.get(element);
      if (rules?.[state?.surface] !== false && (state?.kind !== "playlist" || rules?.hidePlaylistCards) && !shouldRestoreSoftRenderer(element, baseUrl) && !shouldRestoreEndScreenSuggestion(element, baseUrl)) {
        return;
      }
      restoreRenderer(element);
      restored += 1;
    });
    return restored;
  }

  // src/features/mix-blocking/content/targetResolver.js
  var SEMANTIC_CARD_SELECTOR = "article, [role='listitem']";
  function findSemanticMixCard(link) {
    const card = link.closest(SEMANTIC_CARD_SELECTOR);
    if (!card || card.querySelector(SEMANTIC_CARD_SELECTOR)) return null;
    if (!card.matches("[data-is-mix='true'], [list-type='mix' i]")) return null;
    if (getCardLinkKind(link, getPrimaryCardLink(card)) === "secondary") return null;
    const url = window.location.href;
    const { listId, isMix } = getWatchOrPlaylistLink(link.getAttribute("href"), url);
    if (!isMix) return null;
    const actions = card.querySelectorAll("a[href]");
    if (actions.length > 12) return null;
    const videoIds = /* @__PURE__ */ new Set();
    for (const action of actions) {
      const details = getMixUrlDetails(action.href, url);
      if (!details.videoId && !details.listId) continue;
      const target = getWatchOrPlaylistLink(action.getAttribute("href"), url);
      if (!target.isMix || target.listId !== listId) return null;
      if (details.videoId) videoIds.add(details.videoId);
      if (videoIds.size > 1) return null;
    }
    return card;
  }
  function findHeuristicContainer(link) {
    let element = link;
    while (element && element !== document.body) {
      const hasImage = element.querySelector?.("img");
      const linkCount = element.querySelectorAll?.("a[href]").length || 0;
      if (hasImage && linkCount > 1) return element;
      element = element.parentElement;
    }
    return null;
  }
  function findRendererContainer(element) {
    const endScreenSuggestion = findEndScreenSuggestion(element);
    if (endScreenSuggestion) return endScreenSuggestion;
    const richGridItem = element.closest("ytd-rich-item-renderer");
    if (richGridItem && window.location.pathname !== "/watch") return richGridItem;
    return element.closest(CARD_RENDERERS);
  }
  function getResolution(element) {
    if (findEndScreenSuggestion(element)) return "end-screen-suggestion";
    if (element.tagName.toLowerCase() === "ytd-rich-item-renderer") {
      return "home-rich-grid-renderer";
    }
    return "known-youtube-renderer";
  }
  function getAction(surface) {
    if (surface === "endScreen") return "hide-end-screen-suggestion";
    return "soft-collapse-renderer";
  }
  function resolveRemovalTarget(link, surface) {
    const knownRenderer = findRendererContainer(link);
    const renderer = knownRenderer || findSemanticMixCard(link);
    if (!renderer) return null;
    return {
      element: renderer,
      resolution: knownRenderer ? getResolution(renderer) : "semantic-mix-card",
      action: getAction(surface)
    };
  }
  function findPotentialCard(element) {
    return findRendererContainer(element) || findHeuristicContainer(element);
  }

  // src/features/mix-blocking/content/blocking/blocker.js
  var blockedMixKeys = /* @__PURE__ */ new Set();
  var reportedPlacements = /* @__PURE__ */ new WeakMap();
  var noMatch = Object.freeze({
    matched: false,
    removed: false,
    alreadyBlocked: false,
    unresolved: false,
    candidate: null
  });
  var standaloneVideo = Object.freeze({ ...noMatch, matched: true, standaloneRdLink: true });
  function resetBlockedMixKeys() {
    blockedMixKeys.clear();
    reportedPlacements = /* @__PURE__ */ new WeakMap();
  }
  function reportBlocked(surface, event) {
    sendRuntimeMessage({
      type: "mix-blocked",
      surface,
      details: event
    });
  }
  function applyBlock(target, surface, mixKey, triggerLink, eligibility, kind = "mix") {
    const element = target.element;
    const statsKey = `${surface}|${mixKey}`;
    const event = kind === "mix" && reportedPlacements.get(element) !== statsKey ? createBlockDecisionRecord(triggerLink, surface, target, eligibility) : null;
    markRendererBlocked(element, {
      action: target.action,
      mixKey,
      surface,
      triggerLink,
      kind
    });
    if (surface === "endScreen") {
      hideEndScreenSuggestion(element);
    } else {
      element.hidden = true;
      element.style.setProperty("display", "none", "important");
    }
    const isNewMix = Boolean(event && !blockedMixKeys.has(statsKey));
    reportedPlacements.set(element, statsKey);
    if (event) {
      event.result = {
        applied: true,
        action: target.action,
        firstReportForPageKey: isNewMix,
        duplicatePlacement: !isNewMix
      };
      blockedMixKeys.add(statsKey);
      reportBlocked(surface, event);
    }
    return {
      matched: true,
      removed: true,
      alreadyBlocked: false,
      unresolved: false,
      candidate: null,
      playlist: kind === "playlist",
      reported: Boolean(event),
      countLifetime: isNewMix
    };
  }
  function handleMixLink(link, {
    captureCandidate = true,
    standaloneVideos,
    rules = STRICT_BLOCKING_RULES
  } = {}) {
    const { listId, isMix } = getWatchOrPlaylistLink(link.getAttribute("href"), window.location.href);
    if (!listId || !isMix && !rules.hidePlaylistCards) return noMatch;
    const surface = getLinkSurface(link);
    if (!rules[surface] || isInVideoPreview(link) || isInPlaybackQueue(link)) return noMatch;
    const target = resolveRemovalTarget(link, surface);
    if (!target) {
      if (!isMix) return noMatch;
      return {
        matched: true,
        removed: false,
        alreadyBlocked: false,
        unresolved: true,
        candidate: captureCandidate ? createUnresolvedCandidate(link, surface, "no-known-card") : null,
        candidateDropped: !captureCandidate
      };
    }
    if (isMix && standaloneVideos?.has(target.element)) return standaloneVideo;
    if (isMix && target.element.matches?.(MOBILE_VIDEO_RENDERERS) && !collectExplicitMixSignals(target.element).length) {
      standaloneVideos?.add(target.element);
      return standaloneVideo;
    }
    const mixKey = getMixKey(link.href, window.location.href);
    const blockedMixKey = getBlockedRendererMixKey(target.element);
    const rendererMarked = target.element.hasAttribute("data-mix-blocked");
    const rendererReported = reportedPlacements.has(target.element);
    if (isPreviouslyHandledMix({
      blockedMixKey,
      currentMixKey: mixKey,
      rendererMarked,
      rendererReported
    })) {
      if (surface === "endScreen") hideEndScreenSuggestion(target.element);
      return {
        matched: true,
        removed: false,
        alreadyBlocked: true,
        unresolved: false,
        candidate: null,
        playlist: !isMix
      };
    }
    if (!isMix) {
      if (surface === "endScreen" || !isPlaylistCardAction(link, target.element)) return noMatch;
      return applyBlock(target, surface, mixKey, link, null, "playlist");
    }
    const eligibility = getBlockEligibility(link, target.element, {
      assumeTriggerVisible: rendererMarked && Boolean(blockedMixKey) && blockedMixKey === mixKey
    });
    if (!eligibility.eligible) {
      const standaloneRdLink = eligibility.standaloneSignals.length > 0;
      return {
        matched: true,
        removed: false,
        alreadyBlocked: false,
        unresolved: !standaloneRdLink,
        standaloneRdLink,
        candidate: captureCandidate && !standaloneRdLink ? createUnresolvedCandidate(
          link,
          surface,
          eligibility.reason,
          { eligibility, target }
        ) : null,
        candidateDropped: !captureCandidate && !standaloneRdLink
      };
    }
    return applyBlock(target, surface, mixKey, link, eligibility);
  }

  // src/features/mix-blocking/core/manualCandidate.js
  var LIKELY_SCORE = 45;
  function analyzeManualCandidate(input = {}) {
    const evidence = [];
    let score = 0;
    function add(condition, weight, label) {
      if (!condition) return;
      score += weight;
      evidence.push(label);
    }
    add(input.hasMixUrl, input.hasStandaloneVideoEvidence ? 0 : 100, "url:list=RD");
    add(input.hasRdMarker, 80, "dom:content-id-RD");
    add(input.hasDataMix, 75, "attribute:data-is-mix");
    add(input.hasMixListType, 75, "attribute:list-type=mix");
    add(input.hasRadioRenderer, 70, "renderer:radio");
    add(input.hasMixOverlay, 65, "overlay:mix");
    add(input.hasExactSystemMixLabel, 60, "label:system-mix");
    add(input.hasMixText, 25, "text:mix-word");
    add(input.hasCollectionMarker, 18, "renderer:collection");
    add(input.hasPlaylistMarker, 0, "renderer:playlist-context");
    add(input.hasNonRdPlaylistUrl, 0, "url:list=non-RD-context");
    const hasAuthoritativeSignal = Boolean(
      input.hasMixUrl && !input.hasStandaloneVideoEvidence || input.hasRdMarker || input.hasDataMix || input.hasMixListType || input.hasRadioRenderer || input.hasMixOverlay || input.hasExactSystemMixLabel
    );
    if (input.hasNonRdPlaylistUrl && !hasAuthoritativeSignal) {
      score = Math.min(score, LIKELY_SCORE - 1);
    }
    return {
      score,
      evidence,
      likely: score >= LIKELY_SCORE,
      confidence: score >= 90 ? "definite" : score >= LIKELY_SCORE ? "probable" : "context"
    };
  }
  function compareManualCandidates(left, right) {
    if (left.analysis.score !== right.analysis.score) {
      return right.analysis.score - left.analysis.score;
    }
    if (left.viewportDistance !== right.viewportDistance) {
      return left.viewportDistance - right.viewportDistance;
    }
    if (left.rect.y !== right.rect.y) return left.rect.y - right.rect.y;
    return left.rect.x - right.rect.x;
  }
  function canonicalizeUrl(value, baseUrl) {
    if (!value) return "";
    try {
      const url = new URL(value, baseUrl);
      const videoId = url.searchParams.get("v") || "";
      const listId = url.searchParams.get("list") || "";
      const query = [
        ...videoId ? [`v=${videoId}`] : [],
        ...listId ? [`list=${listId}`] : []
      ].join("&");
      return `${url.pathname}${query ? `?${query}` : ""}`;
    } catch (_error) {
      return String(value).slice(0, 500);
    }
  }
  function hashPlacementKey(value) {
    let hash = 14695981039346656037n;
    for (const character of String(value || "")) {
      hash ^= BigInt(character.codePointAt(0));
      hash = BigInt.asUintN(64, hash * 1099511628211n);
    }
    return hash.toString(16).padStart(16, "0");
  }
  function createManualCandidateFingerprint(snapshot, surface, baseUrl, placementKey = "") {
    const mixLink = snapshot?.links?.find((link) => isMixListId(String(link.listId || ""), link.startRadio));
    const stableKey = mixLink ? `rd:${mixLink.videoId || ""}:${mixLink.listId}` : canonicalizeUrl(snapshot?.primaryLink?.url, baseUrl) || [
      snapshot?.identity?.tag,
      snapshot?.identity?.id,
      ...snapshot?.identity?.classes || [],
      snapshot?.title
    ].filter(Boolean).join(":");
    const contentFingerprint = `manual:${surface}:${stableKey}`;
    if (!placementKey) return contentFingerprint.slice(0, 1e3);
    const placementSuffix = `:placement:${hashPlacementKey(placementKey)}`;
    return `${contentFingerprint.slice(0, 1e3 - placementSuffix.length)}` + placementSuffix;
  }

  // src/features/mix-blocking/content/manual/analysis.js
  var MANUAL_CARD_SELECTOR = [
    "ytd-rich-item-renderer",
    CARD_RENDERERS,
    "a.ytp-modern-videowall-still",
    "a.ytp-videowall-still"
  ].join(", ");
  var MANUAL_SIGNAL_SELECTOR = [
    RADIO_RENDERERS,
    MOBILE_RADIO_OVERLAY,
    'a[href*="list=RD"]',
    '[data-is-mix="true"]',
    '[list-type="mix" i]',
    "yt-collection-thumbnail-view-model",
    "yt-collections-stack",
    ".ytLockupViewModelCollectionStack2",
    '[class*="content-id-RD"]',
    '[class*="listlabel-mix"]',
    ".ytp-modern-videowall-still-listlabel-mix",
    ".ytp-videowall-still-listlabel-mix",
    "yt-thumbnail-overlay-bottom-panel-renderer",
    "ytd-thumbnail-overlay-bottom-panel-renderer",
    "ytd-thumbnail-overlay-side-panel-renderer"
  ].join(", ");
  var COLLECTION_SELECTOR = [
    "yt-collection-thumbnail-view-model",
    "yt-collections-stack",
    ".ytLockupViewModelCollectionStack2",
    '[class*="CollectionStack"]'
  ].join(", ");
  var MIX_OVERLAY_SELECTOR = [
    MOBILE_RADIO_OVERLAY,
    '[data-is-mix="true"]',
    '[list-type="mix" i]',
    '[class*="listlabel-mix"]',
    ".ytp-modern-videowall-still-listlabel-mix",
    ".ytp-videowall-still-listlabel-mix"
  ].join(", ");
  var SYSTEM_MIX_LABEL_SELECTOR2 = [
    "yt-collections-stack",
    '[class*="listlabel"]',
    ".ytBadgeShapeText",
    '[class*="BadgeShapeText"]',
    "yt-thumbnail-overlay-bottom-panel-renderer",
    "ytd-thumbnail-overlay-bottom-panel-renderer",
    "ytd-thumbnail-overlay-side-panel-renderer"
  ].join(", ");
  function matchesOrContains2(element, selector) {
    return Boolean(
      element?.matches?.(selector) || element?.querySelector?.(selector)
    );
  }
  function getCardLinks(card) {
    return [
      ...card.matches?.("a[href]") ? [card] : [],
      ...card.querySelectorAll("a[href]")
    ];
  }
  function getAccessibleText(card) {
    const values = [];
    const elements = [
      card,
      ...Array.from(card.querySelectorAll(
        "[aria-label], [title], [data-is-mix], [list-type]"
      )).slice(0, 40)
    ];
    elements.forEach((element) => {
      for (const name of ["aria-label", "title", "data-is-mix", "list-type"]) {
        const value = getTextSummary(element.getAttribute?.(name));
        if (value && !values.includes(value)) values.push(value);
      }
    });
    return values.join(" ").slice(0, 1200);
  }
  function getSystemMixLabelElement(card) {
    const elements = [
      ...card.matches?.(SYSTEM_MIX_LABEL_SELECTOR2) ? [card] : [],
      ...card.querySelectorAll(SYSTEM_MIX_LABEL_SELECTOR2)
    ];
    return elements.find((element) => {
      const text = getTextSummary(
        element.getAttribute?.("aria-label") || element.getAttribute?.("title") || element.textContent
      );
      return /^(?:my\s+)?mix(?:\s*(?:[-–—:·|]|\d).*)?$/i.test(text);
    }) || null;
  }
  function getListId(value) {
    try {
      return new URL(value, window.location.href).searchParams.get("list") || "";
    } catch (_error) {
      return "";
    }
  }
  function createMatchedSignal(kind, element, card) {
    return {
      kind,
      identity: getElementIdentity(element),
      text: getTextSummary(
        element?.getAttribute?.("aria-label") || element?.getAttribute?.("title") || element?.textContent
      ),
      url: String(element?.href || "").slice(0, 1e3),
      domPath: getCompactDomPath(element, card)
    };
  }
  function findMatch(card, selector) {
    return card.matches?.(selector) ? card : card.querySelector(selector);
  }
  function collectMatchedSignals(card, radioLink, systemLabel) {
    const definitions = [
      ["url:list=RD", radioLink],
      ["dom:content-id-RD", findMatch(card, RD_MARKER_SELECTOR)],
      ["attribute:data-is-mix", findMatch(card, '[data-is-mix="true"]')],
      ["attribute:list-type=mix", findMatch(card, '[list-type="mix" i]')],
      ["renderer:radio", findMatch(card, RADIO_RENDERERS)],
      ["overlay:mobile-radio", findMatch(card, MOBILE_RADIO_OVERLAY)],
      ["label:system-mix", systemLabel],
      ["renderer:collection", findMatch(card, COLLECTION_SELECTOR)]
    ];
    return definitions.filter(([, element]) => Boolean(element)).slice(0, 12).map(([kind, element]) => createMatchedSignal(kind, element, card));
  }
  function analyzeManualCard(card) {
    const links = getCardLinks(card);
    const radioLink = links.find((link) => isMixUrl(link.href, window.location.href));
    const standaloneSignals = radioLink && !findEndScreenSuggestion(card) ? collectStandaloneVideoSignals(card, radioLink) : [];
    const cardText = getTextSummary(card.textContent, 1200);
    const accessibleText = getAccessibleText(card);
    const identityText = `${card.tagName || ""} ${card.className || ""}`;
    const systemMixLabel = getSystemMixLabelElement(card);
    const listIds = links.map((link) => getListId(link.href)).filter(Boolean);
    const analysis = analyzeManualCandidate({
      hasMixUrl: Boolean(radioLink),
      hasStandaloneVideoEvidence: standaloneSignals.length > 0,
      hasRdMarker: matchesOrContains2(card, RD_MARKER_SELECTOR),
      hasDataMix: matchesOrContains2(card, '[data-is-mix="true"]'),
      hasMixListType: matchesOrContains2(card, '[list-type="mix" i]'),
      hasRadioRenderer: /radio-renderer/i.test(identityText) || matchesOrContains2(card, RADIO_RENDERERS),
      hasMixOverlay: matchesOrContains2(card, MIX_OVERLAY_SELECTOR),
      hasExactSystemMixLabel: Boolean(systemMixLabel),
      hasMixText: /\bmix\b/i.test(`${cardText} ${accessibleText}`),
      hasCollectionMarker: matchesOrContains2(card, COLLECTION_SELECTOR),
      hasPlaylistMarker: /playlist-renderer/i.test(identityText),
      hasNonRdPlaylistUrl: listIds.some((listId) => !listId.startsWith("RD"))
    });
    return {
      ...analysis,
      evidence: [...analysis.evidence, ...standaloneSignals],
      matchedSignals: collectMatchedSignals(card, radioLink, systemMixLabel)
    };
  }

  // src/features/mix-blocking/content/manual/capture.js
  var MAX_CAPTURED_CANDIDATES = 20;
  var MAX_FULL_CANDIDATES = 4;
  var MAX_CAPTURE_BYTES = 16e4;
  var VIEWPORT_MARGIN = 96;
  function isInViewport(rect) {
    return rect.bottom >= -VIEWPORT_MARGIN && rect.right >= -VIEWPORT_MARGIN && rect.top <= window.innerHeight + VIEWPORT_MARGIN && rect.left <= window.innerWidth + VIEWPORT_MARGIN;
  }
  function getViewportDistance(rect) {
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const viewportX = window.innerWidth / 2;
    const viewportY = window.innerHeight / 2;
    return Math.round(Math.hypot(centerX - viewportX, centerY - viewportY));
  }
  function intersectsViewport(rect) {
    return rect.bottom >= 0 && rect.right >= 0 && rect.top <= window.innerHeight && rect.left <= window.innerWidth;
  }
  function collectVisibleCards() {
    const sources = [
      ...document.querySelectorAll(MANUAL_CARD_SELECTOR),
      ...document.querySelectorAll(MANUAL_SIGNAL_SELECTOR)
    ];
    const cards = /* @__PURE__ */ new Set();
    const records = [];
    sources.forEach((source) => {
      if (isInVideoPreview(source) || isInPlaybackQueue(source)) return;
      const card = findPotentialCard(source) || (source.matches?.(MANUAL_CARD_SELECTOR) ? source : null);
      if (!card || cards.has(card) || card.closest?.('[data-mix-blocked="true"]')) {
        return;
      }
      cards.add(card);
      const visibility = getElementVisibility(card);
      const rect = card.getBoundingClientRect();
      if (!visibility?.visible || !isInViewport(rect)) return;
      records.push({
        card,
        analysis: analyzeManualCard(card),
        intersectsViewport: intersectsViewport(rect),
        viewportDistance: getViewportDistance(rect),
        rect: {
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          width: Math.round(rect.width),
          height: Math.round(rect.height)
        }
      });
    });
    return {
      rendererMatches: sources.length,
      uniqueCards: cards.size,
      records: records.sort(compareManualCandidates)
    };
  }
  function compactCardSnapshot(card) {
    if (!card) return card;
    const links = Array.isArray(card.links) ? card.links : [];
    const structureNodes = Array.isArray(card.structure?.nodes) ? card.structure.nodes.slice(0, 12) : [];
    return {
      ...card,
      text: String(card.text || "").slice(0, 400),
      links: links.slice(0, 4),
      linksTruncated: Boolean(card.linksTruncated || links.length > 4),
      structure: card.structure ? {
        format: card.structure.format,
        capturedNodes: card.structure.capturedNodes,
        nodes: structureNodes,
        truncated: true,
        evidenceCompacted: true
      } : null
    };
  }
  function createCandidate(record, index, requestId, page) {
    let card = createCardSnapshot(record.card, null, {
      maxLinks: 8,
      maxNodes: 40,
      maxDepth: 6
    });
    let evidenceCompacted = false;
    const surface = findEndScreenSuggestion(record.card) ? "endScreen" : getCurrentSurface();
    const placementKey = getCompactDomPath(record.card, null, 10);
    const contentFingerprint = createManualCandidateFingerprint(
      card,
      surface,
      window.location.href
    );
    if (index >= MAX_FULL_CANDIDATES) {
      card = compactCardSnapshot(card);
      evidenceCompacted = true;
    }
    return {
      fingerprint: createManualCandidateFingerprint(
        card,
        surface,
        window.location.href,
        placementKey
      ),
      contentFingerprint,
      placementKey,
      captureRequestId: requestId,
      outcome: record.analysis.likely ? "manual-likely-missed-mix" : "manual-visible-card-context",
      observedAt: (/* @__PURE__ */ new Date()).toISOString(),
      surface,
      confidence: record.analysis.confidence,
      score: record.analysis.score,
      evidence: [
        record.intersectsViewport ? "manual-capture:intersects-viewport" : "manual-capture:within-96px-margin",
        ...record.analysis.evidence
      ],
      matchedSignals: record.analysis.matchedSignals,
      evidenceCompacted,
      viewportDistance: record.viewportDistance,
      card,
      page
    };
  }
  function encodedBytes(value) {
    return new TextEncoder().encode(JSON.stringify(value)).byteLength;
  }
  function settleEncodedBytes(result) {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const bytes = encodedBytes(result);
      if (result.summary.encodedBytes === bytes) return bytes;
      result.summary.encodedBytes = bytes;
    }
    return encodedBytes(result);
  }
  function fitCaptureBudget(result) {
    while (settleEncodedBytes(result) > MAX_CAPTURE_BYTES) {
      const full = [...result.candidates].reverse().find((candidate) => !candidate.evidenceCompacted && Array.isArray(candidate.card?.structure?.nodes));
      if (full) {
        full.card = compactCardSnapshot(full.card);
        full.evidenceCompacted = true;
        result.summary.evidenceCompacted += 1;
        continue;
      }
      if (result.candidates.length === 0) break;
      result.candidates.pop();
      result.summary.candidatesOmitted += 1;
    }
    result.summary.candidatesCaptured = result.candidates.length;
    result.status = result.candidates.length > 0 ? "captured" : "empty";
    settleEncodedBytes(result);
    return result;
  }
  function captureManualMissedMix({ requestId, pageSessionId }) {
    const capturedAt = (/* @__PURE__ */ new Date()).toISOString();
    const page = getDiagnosticPage();
    const collected = collectVisibleCards();
    const selected = collected.records.slice(0, MAX_CAPTURED_CANDIDATES);
    const candidates = selected.map((record, index) => createCandidate(record, index, requestId, page));
    const likelyCandidates = collected.records.filter((record) => record.analysis.likely).length;
    const result = {
      schemaVersion: 2,
      requestId,
      pageSessionId,
      status: candidates.length > 0 ? "captured" : "empty",
      capturedAt,
      page,
      summary: {
        selectorVersion: 2,
        rendererMatches: collected.rendererMatches,
        uniqueCardsInspected: collected.uniqueCards,
        visibleCardsInspected: collected.records.length,
        likelyCandidates,
        contextCandidates: Math.max(
          0,
          collected.records.length - likelyCandidates
        ),
        candidateLimit: MAX_CAPTURED_CANDIDATES,
        candidatesCaptured: candidates.length,
        candidatesOmitted: Math.max(0, collected.records.length - selected.length),
        evidenceCompacted: Math.max(
          0,
          candidates.length - MAX_FULL_CANDIDATES
        ),
        encodedBytes: 0
      },
      candidates
    };
    return fitCaptureBudget(result);
  }

  // src/features/mix-blocking/content/scanRoots.js
  var POTENTIAL_MIX_SELECTOR = [
    "a[href]",
    '[data-mix-blocked="true"]',
    RADIO_RENDERERS,
    MOBILE_RADIO_OVERLAY,
    '[data-is-mix="true"]',
    '[list-type="mix" i]',
    "yt-collection-thumbnail-view-model",
    "yt-collections-stack",
    '[class*="listlabel-mix"]',
    '[class*="content-id-RD"]',
    "yt-thumbnail-overlay-bottom-panel-renderer",
    "ytd-thumbnail-overlay-bottom-panel-renderer",
    "ytd-thumbnail-overlay-side-panel-renderer"
  ].join(", ");
  var MIX_MARKER_SELECTOR = [
    RADIO_RENDERERS,
    MOBILE_RADIO_OVERLAY,
    "[data-is-mix]",
    "[list-type]",
    "yt-collection-thumbnail-view-model",
    "yt-collections-stack",
    '[class*="listlabel-mix"]',
    '[class*="content-id-RD"]'
  ].join(", ");
  function findBlockedRoot(element) {
    return element?.closest?.("[data-mix-blocked='true']") || null;
  }
  function normalizeMixScanRoot(element) {
    if (!element || element === document) return element;
    return findBlockedRoot(element) || findRendererContainer(element) || element;
  }
  function isRelevantMixScanRoot(root, context = {}) {
    if (!root?.querySelectorAll) return false;
    if (root === document) return true;
    const target = context.target || root;
    const attributeName = context.attributeName || "";
    if (attributeName === "href") {
      return Boolean(target.matches?.("a"));
    }
    if (attributeName === "overlay-style") {
      return Boolean(target.matches?.("ytd-thumbnail-overlay-time-status-renderer"));
    }
    if (["data-is-mix", "list-type"].includes(attributeName)) return true;
    if (["aria-label", "title"].includes(attributeName)) {
      const value = target.getAttribute?.(attributeName) || "";
      return /\bmix\b/i.test(value) || Boolean(target.matches?.(MIX_MARKER_SELECTOR));
    }
    return Boolean(
      root.matches?.(POTENTIAL_MIX_SELECTOR) || root.querySelector?.(POTENTIAL_MIX_SELECTOR)
    );
  }

  // src/features/mix-blocking/content/blocking/passiveBudget.js
  var MAX_PASSIVE_CANDIDATES_PER_SCAN = 20;
  function createPassiveCandidateBudget(limit = MAX_PASSIVE_CANDIDATES_PER_SCAN) {
    const safeLimit = Math.max(0, Number(limit) || 0);
    let retained = 0;
    let dropped = 0;
    return {
      hasCapacity() {
        return retained < safeLimit;
      },
      recordDrop() {
        dropped += 1;
      },
      retain(candidate) {
        if (!candidate) return false;
        if (retained >= safeLimit) {
          dropped += 1;
          return false;
        }
        retained += 1;
        return true;
      },
      snapshot() {
        return { dropped, limit: safeLimit, retained };
      }
    };
  }

  // src/features/mix-blocking/content/scanner.js
  function findPotentialUnblockedCandidates(roots, budget) {
    const elements = /* @__PURE__ */ new Set();
    const cards = /* @__PURE__ */ new Set();
    const candidates = [];
    const surface = getCurrentSurface();
    let detected = 0;
    roots.forEach((root) => {
      if (root.matches?.(EXPLICIT_MIX_SIGNAL_SELECTOR)) elements.add(root);
      root.querySelectorAll(EXPLICIT_MIX_SIGNAL_SELECTOR).forEach((element) => elements.add(element));
    });
    elements.forEach((element) => {
      if (isInVideoPreview(element) || isInPlaybackQueue(element)) return;
      const signals = collectExplicitMixSignals(element);
      if (signals.length === 0) return;
      const card = findPotentialCard(element);
      if (!card || cards.has(card) || card.closest?.('[data-mix-blocked="true"]')) {
        return;
      }
      const links = [
        ...card.matches?.(PLAYLIST_LINK_SELECTOR) ? [card] : [],
        ...card.querySelectorAll(PLAYLIST_LINK_SELECTOR)
      ];
      if (links.some((link) => getWatchOrPlaylistLink(
        link.getAttribute("href"),
        window.location.href
      ).isMix)) return;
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
        observedAt: (/* @__PURE__ */ new Date()).toISOString(),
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
    return [...new Set(values)].filter((root) => root?.querySelectorAll && (root === document || root.isConnected !== false));
  }
  function scanForMixes(rootOrRoots = document, observerHealth = {}, getRules2 = () => STRICT_BLOCKING_RULES) {
    const roots = normalizeRoots(rootOrRoots);
    if (roots.length === 0) {
      queueScanDiagnostics({ ...observerHealth, scanPasses: 0 });
      return;
    }
    const rules = getRules2();
    const recycledRenderersRestored = restoreRecycledBlockedRenderers(
      roots,
      window.location.href,
      rules
    );
    const surfaceEnabled = rules[getCurrentSurface()];
    if (!surfaceEnabled && !rules.endScreen) return;
    const candidateBudget = createPassiveCandidateBudget();
    const links = /* @__PURE__ */ new Set();
    roots.forEach((root) => {
      if (root.matches?.(PLAYLIST_LINK_SELECTOR)) links.add(root);
      root.querySelectorAll(PLAYLIST_LINK_SELECTOR).forEach((link) => links.add(link));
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
    const standaloneVideos = /* @__PURE__ */ new WeakSet();
    links.forEach((link) => {
      const result = handleMixLink(link, {
        standaloneVideos,
        captureCandidate: candidateBudget.hasCapacity(),
        rules
      });
      if (!result.matched || result.playlist) return;
      summary.rdLinksSeen++;
      if (result.standaloneRdLink) summary.standaloneRdLinks++;
      if (result.removed) summary.blocked++;
      if (result.alreadyBlocked) summary.alreadyBlocked++;
      if (result.unresolved) summary.unresolved++;
      if (result.candidate && candidateBudget.retain(result.candidate)) {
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
  }

  // src/features/url-cleaning/content/cleaner.js
  function reportUrlCleaned(originalUrl, cleanedUrl, trigger, action) {
    const details = getMixUrlDetails(originalUrl, window.location.href);
    return sendRuntimeMessage({
      type: "mix-url-cleaned",
      details: {
        ...getDiagnosticEventMeta("url-cleaned"),
        trigger,
        action,
        originalUrl: String(originalUrl).slice(0, 1e3),
        cleanedUrl: String(cleanedUrl).slice(0, 1e3),
        removedParameters: {
          listId: details.listId,
          startRadio: details.startRadio
        },
        page: getDiagnosticPage()
      }
    });
  }
  async function cleanCurrentMixUrl(shouldClean = () => true) {
    if (!shouldClean()) return false;
    const originalUrl = window.location.href;
    const cleanedUrl = getCleanMixUrl(originalUrl, originalUrl);
    if (cleanedUrl === originalUrl) return false;
    await reportUrlCleaned(
      originalUrl,
      cleanedUrl,
      "current-location",
      "location.replace"
    );
    if (window.location.href !== originalUrl || !shouldClean()) return false;
    window.location.replace(cleanedUrl);
    return true;
  }
  function cleanHistoryUrl(value, method) {
    const cleanedUrl = getCleanMixUrl(value, window.location.href);
    if (cleanedUrl !== value) {
      reportUrlCleaned(value, cleanedUrl, `history.${method}`, `history.${method}`);
    }
    return cleanedUrl;
  }

  // src/features/youtube-navigation/content/rootQueue.js
  function addCoalescedRoot(roots, root) {
    if (!root) return { added: false, covered: false, removed: 0 };
    for (const existing of roots) {
      if (existing === root || existing.contains?.(root)) {
        return { added: false, covered: true, removed: 0 };
      }
    }
    let removed = 0;
    for (const existing of [...roots]) {
      if (root.contains?.(existing)) {
        roots.delete(existing);
        removed += 1;
      }
    }
    roots.add(root);
    return { added: true, covered: false, removed };
  }
  function takeConnectedRoots(roots) {
    const connected = [...roots].filter((root) => root === globalThis.document || root?.isConnected !== false);
    roots.clear();
    return connected;
  }

  // src/features/youtube-navigation/content/observer.js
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
  function observePageChanges(onElementsAdded, options = {}) {
    const pendingRoots = /* @__PURE__ */ new Set();
    const normalizeRoot = options.normalizeRoot || ((root) => root);
    const isRelevantRoot = options.isRelevantRoot || (() => true);
    let scanScheduled = false;
    let scanTimer = null;
    let batchHealth = createBatchHealth();
    function takeBatch() {
      const queuedCount = pendingRoots.size;
      const connectedRoots = takeConnectedRoots(pendingRoots);
      const roots = connectedRoots.filter((root) => isRelevantRoot(root));
      if (batchHealth.mutationsObserved > 0) {
        batchHealth.mutationBatches += 1;
      }
      batchHealth.rootsDisconnected += queuedCount - connectedRoots.length;
      batchHealth.rootsIrrelevantAtFlush += connectedRoots.length - roots.length;
      batchHealth.rootsScanned = roots.length;
      const health = batchHealth;
      batchHealth = createBatchHealth();
      return { roots, health };
    }
    function flushScan2() {
      scanScheduled = false;
      scanTimer = null;
      const { roots, health } = takeBatch();
      onElementsAdded(roots, health);
    }
    function ensureScanScheduled() {
      if (scanScheduled) return;
      scanScheduled = true;
      scanTimer = window.setTimeout(flushScan2, 100);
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
    const observer = new MutationObserver((mutations) => {
      batchHealth.mutationsObserved += mutations.length;
      for (const mutation of mutations) {
        if (mutation.removedNodes?.length && options.removalRoot) {
          const root = options.removalRoot(mutation.target);
          if (root) scheduleScan(root, { mutationType: mutation.type });
        }
        if (mutation.type === "attributes" && mutation.target?.nodeType === Node.ELEMENT_NODE) {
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
  function watchNavigation(onNavigation2, cleanHistoryUrl2) {
    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;
    function cleanArgs(args, method) {
      if (args.length < 3) return args;
      const cleanedUrl = cleanHistoryUrl2(args[2], method);
      if (cleanedUrl === args[2]) return args;
      const nextArgs = Array.from(args);
      nextArgs[2] = cleanedUrl;
      return nextArgs;
    }
    history.pushState = function() {
      const result = originalPushState.apply(this, cleanArgs(arguments, "pushState"));
      onNavigation2("history.pushState");
      return result;
    };
    history.replaceState = function() {
      const result = originalReplaceState.apply(
        this,
        cleanArgs(arguments, "replaceState")
      );
      onNavigation2("history.replaceState");
      return result;
    };
    window.addEventListener("popstate", () => onNavigation2("popstate"));
    window.addEventListener("hashchange", () => onNavigation2("hashchange"));
    window.navigation?.addEventListener(
      "currententrychange",
      () => onNavigation2("browser-navigation")
    );
    document.addEventListener(
      "yt-navigate-finish",
      () => onNavigation2("yt-navigate-finish")
    );
    document.addEventListener(
      "yt-page-data-updated",
      () => onNavigation2("yt-page-data-updated")
    );
  }

  // src/app/content/navigationScan.js
  function createNavigationScanGate() {
    let sequence = 0;
    let activeGeneration = 0;
    let deferredHealth = {};
    return {
      begin() {
        sequence += 1;
        activeGeneration = sequence;
        deferredHealth = {};
        return activeGeneration;
      },
      complete(generation) {
        if (generation !== activeGeneration) return null;
        const health = deferredHealth;
        activeGeneration = 0;
        deferredHealth = {};
        return health;
      },
      defer(health = {}) {
        if (!activeGeneration) return false;
        for (const [key, value] of Object.entries(health)) {
          const count = Number(value);
          if (Number.isFinite(count)) {
            deferredHealth[key] = (Number(deferredHealth[key]) || 0) + count;
          }
        }
        return true;
      },
      isCurrent(generation) {
        return Boolean(activeGeneration) && generation === activeGeneration;
      }
    };
  }
  async function finishNavigationScan({
    isCurrentNavigation,
    cleanCurrentMixUrl: cleanCurrentMixUrl2,
    resetPending,
    scanForMixes: scanForMixes2
  }) {
    if (!isCurrentNavigation()) return false;
    if (await cleanCurrentMixUrl2()) return false;
    if (!isCurrentNavigation()) return false;
    const pendingHealth = resetPending() || {};
    scanForMixes2(pendingHealth);
    return true;
  }

  // src/features/diagnostics/core/pageIdentity.js
  function canonicalizeDiagnosticPageUrl(value) {
    return parseYouTubePage(value)?.href || "";
  }

  // src/app/content/runtimeMessages.js
  function isCaptureRequest(message) {
    return message?.type === "capture-visible-mix-evidence" && message.schemaVersion === 2 && typeof message.requestId === "string" && message.requestId.length > 0 && message.requestId.length <= 120 && typeof message.expectedPageSessionId === "string" && message.expectedPageSessionId.length > 0 && message.expectedPageSessionId.length <= 120 && typeof message.expectedPageUrl === "string" && message.expectedPageUrl.length > 0 && message.expectedPageUrl.length <= 1e3 && Boolean(canonicalizeDiagnosticPageUrl(message.expectedPageUrl));
  }
  function createStaleResponse(message) {
    return {
      schemaVersion: 2,
      requestId: message.requestId,
      pageSessionId: getDiagnosticSessionId(),
      status: "stale",
      capturedAt: (/* @__PURE__ */ new Date()).toISOString(),
      summary: {},
      candidates: []
    };
  }
  function registerContentRuntimeMessages({ onReset }) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (sender.id !== chrome.runtime.id) return false;
      if (message?.type === "get-page-session") {
        sendResponse({ sessionId: getDiagnosticSessionId() });
        return false;
      }
      if (message?.type === "reset-page-diagnostics") {
        onReset();
        return false;
      }
      if (!isCaptureRequest(message)) return false;
      const sessionBefore = getDiagnosticSessionId();
      const pageBefore = canonicalizeDiagnosticPageUrl(window.location.href);
      const expectedPageUrl = canonicalizeDiagnosticPageUrl(
        message.expectedPageUrl
      );
      if (sessionBefore !== message.expectedPageSessionId || pageBefore !== expectedPageUrl) {
        sendResponse(createStaleResponse(message));
        return false;
      }
      const result = captureManualMissedMix({
        requestId: message.requestId,
        pageSessionId: sessionBefore
      });
      if (getDiagnosticSessionId() !== sessionBefore || canonicalizeDiagnosticPageUrl(window.location.href) !== pageBefore) {
        sendResponse(createStaleResponse(message));
        return false;
      }
      sendResponse(result);
      return false;
    });
  }

  // src/app/content/index.js
  var lastPageUrl = null;
  var pageObserver = null;
  var configuredRules;
  var appliedRules;
  var pausedUntil = 0;
  var rulesRequest = 0;
  var navigationScanGate = createNavigationScanGate();
  var syncAutoplay;
  var getRules = () => pausedUntil && getActivePause(pausedUntil) ? PAUSED_BLOCKING_RULES : configuredRules;
  var schedulePauseEnd = createPauseTimer(applyBlockingRules);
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
    const isCurrentNavigation = () => navigationScanGate.isCurrent(navigation.generation) && navigationUrl === lastPageUrl && navigationUrl === window.location.href;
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
        scanForMixes: (health) => scanForMixes(document, health, getRules)
      });
    } finally {
      navigationScanGate.complete(navigation.generation);
    }
  }
  function start() {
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
      removalRoot: findBlockedRoot,
      isRelevantRoot: isRelevantMixScanRoot
    });
    watchNavigation(onNavigation, (url, method) => getRules().cleanMixLinks ? cleanHistoryUrl(url, method) : url);
    registerContentRuntimeMessages({
      onReset: () => onNavigation("counter-reset", true)
    });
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
    if (!navigationScanGate.defer()) scanForMixes(document, {}, getRules);
  }
  async function refreshRules() {
    const revision = ++rulesRequest;
    const response = await chrome.runtime.sendMessage({ type: "get-blocking-rules" }).catch(() => null);
    if (revision !== rulesRequest || !response?.ok && configuredRules) return;
    configuredRules = normalizeBlockingRules(response?.rules);
    pausedUntil = response?.pausedUntil;
    applyBlockingRules();
  }
  if (claimDocumentPart("content")) {
    syncAutoplay = connectAutoplayControl();
    chrome.storage.onChanged.addListener((changes, area) => {
      if (blockingSettingsChanged(changes, area)) refreshRules();
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && pausedUntil) applyBlockingRules();
    });
    refreshRules();
  }
})();
