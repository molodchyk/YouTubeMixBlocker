// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { sendRuntimeMessage } from "../../../platform/chrome/runtime.js";
import {
  getDiagnosticEventMeta,
  getDiagnosticPage
} from "../../diagnostics/content/index.js";
import {
  getCleanMixUrl,
  getMixUrlDetails
} from "../../mix-blocking/core/index.js";

function reportUrlCleaned(originalUrl, cleanedUrl, trigger, action) {
  const details = getMixUrlDetails(originalUrl, window.location.href);

  return sendRuntimeMessage({
    type: "mix-url-cleaned",
    details: {
      ...getDiagnosticEventMeta("url-cleaned"),
      trigger,
      action,
      originalUrl: String(originalUrl).slice(0, 1000),
      cleanedUrl: String(cleanedUrl).slice(0, 1000),
      removedParameters: {
        listId: details.listId,
        startRadio: details.startRadio
      },
      page: getDiagnosticPage()
    }
  });
}

export async function cleanCurrentMixUrl(shouldClean = () => true) {
  if (!shouldClean()) return false;

  const originalUrl = window.location.href;
  const cleanedUrl = getCleanMixUrl(originalUrl, originalUrl);

  if (cleanedUrl === originalUrl) return false;

  if (window.location.pathname === "/watch") {
    await reportUrlCleaned(
      originalUrl,
      cleanedUrl,
      "current-location",
      "location.replace"
    );
    if (window.location.href !== originalUrl || !shouldClean()) return false;

    console.log("Mix URL redirected:", cleanedUrl);
    window.location.replace(cleanedUrl);
    return true;
  }

  history.replaceState(history.state, "", cleanedUrl);
  await reportUrlCleaned(
    originalUrl,
    cleanedUrl,
    "current-location",
    "history.replaceState"
  );
  console.log("Mix URL cleaned:", cleanedUrl);
  return false;
}

export function cleanHistoryUrl(value, method) {
  const cleanedUrl = getCleanMixUrl(value, window.location.href);

  if (cleanedUrl !== value) {
    reportUrlCleaned(value, cleanedUrl, `history.${method}`, `history.${method}`);
    console.log("Mix URL cleaned:", cleanedUrl);
  }

  return cleanedUrl;
}
