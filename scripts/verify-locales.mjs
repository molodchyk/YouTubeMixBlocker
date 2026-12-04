// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromeLocales } from "./chrome-locales.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const failures = [];
const englishLocales = new Set(["en", "en_AU", "en_GB", "en_US"]);
const brandMessages = new Set(["appName", "popupTitle"]);
// These localized labels share their spelling with the English labels.
const sharedLabels = {
  popupThemeSystem: new Set(["da", "de", "no", "sv"]),
  blockingModeStrict: new Set(["fr", "ro"]),
  blockingPauseManual: new Set(["no"])
};

function fail(message) {
  failures.push(message);
}

function listDirectories(directory) {
  if (!existsSync(directory)) return [];

  return readdirSync(directory)
    .filter(name => statSync(path.join(directory, name)).isDirectory())
    .sort();
}

function listTextBasenames(directory) {
  if (!existsSync(directory)) return [];

  return readdirSync(directory)
    .filter(name => name.endsWith(".txt"))
    .map(name => path.basename(name, ".txt"))
    .sort();
}

function parseJSON(filePath) {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    fail(`${filePath}: ${error.message}`);
    return null;
  }
}

function assertSameSet(label, actual, expected) {
  const extra = actual.filter(item => !expected.includes(item));
  const missing = expected.filter(item => !actual.includes(item));

  if (missing.length > 0) fail(`${label} missing: ${missing.join(", ")}`);
  if (extra.length > 0) fail(`${label} extra: ${extra.join(", ")}`);
}

function getPlaceholderNames(message) {
  return Object.keys(message.placeholders || {}).sort();
}

function getPlaceholderReferences(message) {
  const names = new Set();
  for (const [, name] of message.matchAll(/\$\$|\$([a-z0-9_@]+)\$/gi)) {
    if (name) names.add(name.toLowerCase());
  }
  return [...names].sort();
}

function verifyMessages(localeDirectory, expectedLocales) {
  const base = parseJSON(path.join(localeDirectory, "en/messages.json"));
  if (!base) return;

  const baseKeys = Object.keys(base).sort();
  const basePlaceholders = Object.fromEntries(
    baseKeys.map(key => [key, getPlaceholderNames(base[key])])
  );

  for (const locale of expectedLocales) {
    const filePath = path.join(localeDirectory, locale, "messages.json");
    const messages = parseJSON(filePath);
    if (!messages) continue;

    const keys = Object.keys(messages).sort();
    assertSameSet(`Chrome ${locale} message keys`, keys, baseKeys);
    if (messages.appLocale?.message !== locale.replaceAll("_", "-")) {
      fail(`Chrome ${locale}.appLocale does not match the catalog language`);
    }

    for (const key of baseKeys) {
      if (!messages[key]) continue;

      const placeholders = getPlaceholderNames(messages[key]);
      assertSameSet(`Chrome ${locale}.${key} placeholders`, placeholders, basePlaceholders[key]);

      const label = `Chrome ${locale}.${key}`;
      for (const name of basePlaceholders[key]) {
        if (messages[key].placeholders?.[name]?.content !== base[key].placeholders[name].content) {
          fail(`${label} has an invalid ${name} substitution`);
        }
      }

      const value = messages[key].message;
      if (typeof value !== "string" || value.trim() === "") {
        fail(`${label} has an empty message`);
        continue;
      }
      if (
        !englishLocales.has(locale) &&
        !brandMessages.has(key) &&
        !sharedLabels[key]?.has(locale) &&
        value.trim() === base[key].message.trim()
      ) {
        fail(`${label} still uses the English message`);
      }
      assertSameSet(
        `${label} placeholder references`,
        getPlaceholderReferences(value),
        basePlaceholders[key].map(name => name.toLowerCase())
      );
    }
  }
}

const chromeLocaleDirectory = path.join(root, "src/chrome/_locales");
const listingDirectory = path.join(root, "store-listing/chrome-web-store/listing");

if (existsSync(path.join(root, "src/_locales"))) {
  fail("src/_locales must not exist; use src/chrome/_locales");
}

if (existsSync(path.join(root, "src/firefox"))) {
  fail("src/firefox must not exist in the Chrome-only project");
}

if (existsSync(path.join(root, "store-listing/firefox-add-ons"))) {
  fail("store-listing/firefox-add-ons must not exist in the Chrome-only project");
}

assertSameSet("Chrome runtime locales", listDirectories(chromeLocaleDirectory), chromeLocales);
assertSameSet("Chrome store listing locales", listTextBasenames(listingDirectory), chromeLocales);

if (existsSync(path.join(listingDirectory, "iw.txt"))) {
  fail("Chrome store listing must use he.txt, not legacy iw.txt");
}

for (const locale of listDirectories(chromeLocaleDirectory)) {
  if (locale.includes("-")) {
    fail(`_locales folder must use underscores, not hyphens: ${locale}`);
  }
}

verifyMessages(chromeLocaleDirectory, chromeLocales);

if (failures.length > 0) {
  console.error(failures.map(message => `- ${message}`).join("\n"));
  process.exit(1);
}

console.log(`Locale verification passed for ${chromeLocales.length} Chrome locales.`);
