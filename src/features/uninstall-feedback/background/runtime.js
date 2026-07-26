// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

const FEEDBACK_URL = "https://molodchyk.com/youtube-mix-blocker/uninstall/";

export async function configureUninstallFeedback() {
  const url = new URL(FEEDBACK_URL);
  url.searchParams.set("source", "chrome");
  url.searchParams.set("version", chrome.runtime.getManifest().version);
  url.searchParams.set("lang", chrome.i18n.getUILanguage());

  await chrome.runtime.setUninstallURL(url.toString());
}
