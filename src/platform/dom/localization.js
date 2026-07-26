// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

const rtlLanguages = new Set(["ar", "fa", "he", "iw", "ur"]);

export function localizeDocument({ getMessage, uiLanguage }) {
  const language = String(uiLanguage || "en").replace(/_/g, "-");
  const baseLanguage = language.split("-")[0].toLowerCase();

  document.documentElement.lang = language;
  document.documentElement.dir = rtlLanguages.has(baseLanguage) ? "rtl" : "ltr";

  document.querySelectorAll("[data-i18n]").forEach(element => {
    const message = getMessage(element.dataset.i18n);
    if (message) element.textContent = message;
  });

  document.querySelectorAll("[data-i18n-aria-label]").forEach(element => {
    const message = getMessage(element.dataset.i18nAriaLabel);
    if (message) element.setAttribute("aria-label", message);
  });
}
