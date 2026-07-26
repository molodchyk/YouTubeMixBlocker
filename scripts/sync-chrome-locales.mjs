// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const chromeLocalesDirectory = path.join(root, "src/chrome/_locales");
const listingDirectory = path.join(root, "store-listing/chrome-web-store/listing");
const githubURL = "https://github.com/molodchyk/YouTubeMixBlocker";
const supportEmail = "molodchykr@gmail.com";
const englishVariantLocales = ["en_AU", "en_GB", "en_US"];

function synchronizeMessages(baseMessages, sourceMessages = {}) {
  return Object.fromEntries(
    Object.entries(baseMessages).map(([key, value]) => [
      key,
      {
        ...value,
        message: sourceMessages[key]?.message || value.message
      }
    ])
  );
}

function createEnglishMessages(baseMessages) {
  return Object.fromEntries(
    Object.entries(baseMessages).map(([key, value]) => [
      key,
      {
        ...value,
        message: key === "appName" || key === "popupTitle"
          ? value.message
          : value.message
      }
    ])
  );
}

function removeGeneratedReleaseNotes(filePath) {
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
  let supportEmailIndex = lines.findIndex(line => line.trim() === supportEmail);
  if (supportEmailIndex === -1) {
    supportEmailIndex = lines.findIndex(line => line.trim() === "EMAIL_PLACEholder");
    if (supportEmailIndex !== -1) {
      lines[supportEmailIndex] = supportEmail;
    }
  }
  const githubURLIndex = lines.findIndex(line => line.trim() === githubURL);

  if (supportEmailIndex === -1 || githubURLIndex === -1 || githubURLIndex <= supportEmailIndex) return;

  let licenseLineIndex = githubURLIndex - 1;
  while (licenseLineIndex >= 0 && lines[licenseLineIndex].trim() === "") {
    licenseLineIndex -= 1;
  }

  let footerHeadingIndex = licenseLineIndex - 1;
  while (footerHeadingIndex >= 0 && lines[footerHeadingIndex].trim() === "") {
    footerHeadingIndex -= 1;
  }

  if (footerHeadingIndex <= supportEmailIndex + 1) return;

  const nextLines = [
    ...lines.slice(0, supportEmailIndex + 1),
    "",
    ...lines.slice(footerHeadingIndex)
  ];

  writeFileSync(filePath, `${nextLines.join("\n").replace(/\n*$/, "")}\n`, "utf8");
}

function normalizeStoreListingFooter(filePath) {
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
  const githubURLIndex = lines.findIndex(line => line.trim() === githubURL);

  if (githubURLIndex <= 0) return;

  let licenseLineIndex = githubURLIndex - 1;
  while (licenseLineIndex >= 0 && lines[licenseLineIndex].trim() === "") {
    licenseLineIndex -= 1;
  }

  let headingIndex = licenseLineIndex - 1;
  while (headingIndex >= 0 && lines[headingIndex].trim() === "") {
    headingIndex -= 1;
  }

  const heading = headingIndex >= 0 ? lines[headingIndex].trim() : "Open source";
  const blockStart = headingIndex >= 0 ? headingIndex : licenseLineIndex;
  let blockEnd = githubURLIndex + 1;
  while (blockEnd < lines.length && lines[blockEnd].trim() === "") {
    blockEnd += 1;
  }

  const withoutFooter = [
    ...lines.slice(0, blockStart),
    ...lines.slice(blockEnd)
  ].join("\n").replace(/\n*$/, "");
  const normalized = [
    withoutFooter,
    "",
    heading,
    "",
    "GPL-3.0-only",
    githubURL
  ].filter((line, index) => index !== 0 || line !== "").join("\n");

  writeFileSync(filePath, `${normalized.replace(/\n*$/, "")}\n`, "utf8");
}

const baseMessages = JSON.parse(readFileSync(path.join(chromeLocalesDirectory, "en/messages.json"), "utf8"));
const englishListing = readFileSync(path.join(listingDirectory, "en.txt"), "utf8");

for (const locale of englishVariantLocales) {
  mkdirSync(path.join(chromeLocalesDirectory, locale), { recursive: true });
  writeFileSync(
    path.join(chromeLocalesDirectory, locale, "messages.json"),
    `${JSON.stringify(createEnglishMessages(baseMessages), null, 2)}\n`,
    "utf8"
  );
  writeFileSync(
    path.join(listingDirectory, `${locale}.txt`),
    englishListing,
    "utf8"
  );
}

const existingRuntimeLocales = readdirSync(chromeLocalesDirectory)
  .filter(locale => locale !== "en" && !englishVariantLocales.includes(locale))
  .filter(locale => existsSync(path.join(chromeLocalesDirectory, locale, "messages.json")));

for (const locale of existingRuntimeLocales) {
  const filePath = path.join(chromeLocalesDirectory, locale, "messages.json");
  const existingMessages = JSON.parse(readFileSync(filePath, "utf8"));
  const synchronizedMessages = synchronizeMessages(
    baseMessages,
    existingMessages
  );

  writeFileSync(
    filePath,
    `${JSON.stringify(synchronizedMessages, null, 2)}\n`,
    "utf8"
  );
}

const legacyHebrewListing = path.join(listingDirectory, "iw.txt");
const canonicalHebrewListing = path.join(listingDirectory, "he.txt");
if (existsSync(legacyHebrewListing) && !existsSync(canonicalHebrewListing)) {
  copyFileSync(legacyHebrewListing, canonicalHebrewListing);
}
if (existsSync(legacyHebrewListing)) {
  unlinkSync(legacyHebrewListing);
}

for (const fileName of readdirSync(listingDirectory).filter(fileName => fileName.endsWith(".txt"))) {
  const filePath = path.join(listingDirectory, fileName);
  removeGeneratedReleaseNotes(filePath);
  normalizeStoreListingFooter(filePath);
}

console.log(
  `Synced ${englishVariantLocales.length + existingRuntimeLocales.length} Chrome locale message sets and normalized Chrome store listing footer text.`
);
