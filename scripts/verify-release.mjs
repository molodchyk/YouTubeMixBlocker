// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { chromeLocales } from "./chrome-locales.mjs";
import { createBuildId } from "./release/build-id.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const failures = [];
const packageJSON = JSON.parse(
  readFileSync(path.join(root, "package.json"), "utf8")
);
const expectedPackageVersion = packageJSON.version;
const latestChromeZip = `youtube-mix-blocker-chrome-${expectedPackageVersion}.zip`;

function fail(message) {
  failures.push(message);
}

function runNodeScript(scriptName) {
  execFileSync(process.execPath, [path.join(root, "scripts", scriptName)], {
    cwd: root,
    stdio: "inherit"
  });
}

function readText(relativePath) {
  return readFileSync(path.join(root, relativePath), "utf8");
}

function assertIncludes(relativePath, expected) {
  const content = readText(relativePath);

  if (!content.includes(expected)) {
    fail(`${relativePath} must include: ${expected}`);
  }
}

function assertMissing(relativePath) {
  if (existsSync(path.join(root, relativePath))) {
    fail(`${relativePath} must not exist in the Chrome-only project`);
  }
}

function listFiles(directory) {
  if (!existsSync(directory)) return [];

  return readdirSync(directory)
    .filter(name => statSync(path.join(directory, name)).isFile())
    .sort();
}

function walkFiles(directory) {
  if (!existsSync(directory)) return [];

  const results = [];

  for (const name of readdirSync(directory)) {
    const filePath = path.join(directory, name);
    const stats = statSync(filePath);

    if (stats.isDirectory()) {
      results.push(...walkFiles(filePath));
    } else if (stats.isFile()) {
      results.push(filePath);
    }
  }

  return results.sort();
}

function findEndOfCentralDirectory(buffer, zipPath) {
  const minimumOffset = Math.max(0, buffer.length - 65_557);

  for (let offset = buffer.length - 22; offset >= minimumOffset; offset -= 1) {
    if (
      buffer.readUInt32LE(offset) === 0x06054b50 &&
      offset + 22 + buffer.readUInt16LE(offset + 20) === buffer.length
    ) {
      return offset;
    }
  }

  throw new Error(`${zipPath} has no ZIP end-of-central-directory record`);
}

function readZipEntries(zipPath) {
  const buffer = readFileSync(zipPath);
  const endOffset = findEndOfCentralDirectory(buffer, zipPath);
  const entryCount = buffer.readUInt16LE(endOffset + 10);
  const centralDirectoryOffset = buffer.readUInt32LE(endOffset + 16);
  const entries = new Map();
  let offset = centralDirectoryOffset;

  if (entryCount === 0xffff || centralDirectoryOffset === 0xffffffff) {
    throw new Error(`${zipPath} uses unsupported ZIP64 records`);
  }

  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error(`${zipPath} has an invalid central-directory entry at index ${index}`);
    }

    const flags = buffer.readUInt16LE(offset + 8);
    const compressionMethod = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const fileNameLength = buffer.readUInt16LE(offset + 28);
    const extraFieldLength = buffer.readUInt16LE(offset + 30);
    const fileCommentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const fileNameStart = offset + 46;
    const fileNameEnd = fileNameStart + fileNameLength;

    if (fileNameEnd > buffer.length) {
      throw new Error(`${zipPath} has a truncated filename at entry ${index}`);
    }

    const entryName = buffer
      .toString("utf8", fileNameStart, fileNameEnd)
      .replaceAll("\\", "/");
    offset = fileNameEnd + extraFieldLength + fileCommentLength;

    if (entryName.endsWith("/")) continue;
    if (
      entryName.startsWith("/") ||
      entryName.startsWith("../") ||
      entryName.includes("/../") ||
      /^[A-Za-z]:\//.test(entryName)
    ) {
      throw new Error(`${zipPath} contains an unsafe entry path: ${entryName}`);
    }
    if (entries.has(entryName)) {
      throw new Error(`${zipPath} contains a duplicate entry: ${entryName}`);
    }
    if ((flags & 0x1) !== 0) {
      throw new Error(`${zipPath} contains an encrypted entry: ${entryName}`);
    }
    if (localHeaderOffset + 30 > buffer.length ||
        buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error(`${zipPath} has an invalid local header for ${entryName}`);
    }

    const localFileNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraFieldLength = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localFileNameLength + localExtraFieldLength;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > buffer.length) {
      throw new Error(`${zipPath} has truncated data for ${entryName}`);
    }

    const compressedData = buffer.subarray(dataStart, dataEnd);
    let data;

    if (compressionMethod === 0) {
      data = Buffer.from(compressedData);
    } else if (compressionMethod === 8) {
      data = inflateRawSync(compressedData);
    } else {
      throw new Error(
        `${zipPath} uses unsupported compression method ${compressionMethod} for ${entryName}`
      );
    }

    if (data.length !== uncompressedSize) {
      throw new Error(
        `${zipPath} entry ${entryName} has ${data.length} bytes; expected ${uncompressedSize}`
      );
    }

    entries.set(entryName, data);
  }

  return entries;
}

function readDirectoryEntries(directory) {
  return new Map(walkFiles(directory).map(filePath => [
    path.relative(directory, filePath).replaceAll("\\", "/"),
    readFileSync(filePath)
  ]));
}

function formatPaths(paths) {
  const maximumShown = 8;
  const shown = paths.slice(0, maximumShown);
  const remainder = paths.length - shown.length;
  return `${shown.join(", ")}${remainder > 0 ? ` (+${remainder} more)` : ""}`;
}

function compareZipWithDist(zipPath) {
  const archiveEntries = readZipEntries(zipPath);
  const distEntries = readDirectoryEntries(path.join(root, "dist"));
  const missing = [...distEntries.keys()].filter(name => !archiveEntries.has(name));
  const extra = [...archiveEntries.keys()].filter(name => !distEntries.has(name));
  const changed = [...distEntries.keys()].filter(name => (
    archiveEntries.has(name) && !distEntries.get(name).equals(archiveEntries.get(name))
  ));

  if (missing.length > 0) {
    fail(`release/${path.basename(zipPath)} is missing dist files: ${formatPaths(missing)}`);
  }
  if (extra.length > 0) {
    fail(`release/${path.basename(zipPath)} has files not present in dist: ${formatPaths(extra)}`);
  }
  if (changed.length > 0) {
    fail(`release/${path.basename(zipPath)} has stale file bytes: ${formatPaths(changed)}`);
  }
}

function isSecretPath(relativePath) {
  const normalizedPath = relativePath.replace(/\\/g, "/");

  return normalizedPath === "secret" ||
    normalizedPath.startsWith("secret/") ||
    normalizedPath.endsWith("/secret") ||
    normalizedPath.includes("/secret/") ||
    normalizedPath.endsWith("/amo-env.ps1") ||
    normalizedPath === "amo-env.ps1";
}

function verifyReleaseZips() {
  const releaseDirectory = path.join(root, "release");
  if (!existsSync(releaseDirectory)) return;
  const manifest = JSON.parse(readText("dist/manifest.json"));

  if (manifest.version !== expectedPackageVersion) {
    fail(
      `Release package version constant ${expectedPackageVersion} does not match ` +
      `dist manifest version ${manifest.version}`
    );
  }

  if (
    packageJSON.scripts?.package !==
    "npm run build && node scripts/package-chrome.mjs"
  ) {
    fail("package.json package script must build and run scripts/package-chrome.mjs");
  }

  for (const fileName of listFiles(releaseDirectory)) {
    if (/^youtube-mix-blocker-.*\.zip$/.test(fileName) && fileName !== latestChromeZip) {
      fail(`release/${fileName} is stale or non-Chrome; latest CWS package is ${latestChromeZip}`);
    }
  }

  const latestZipPath = path.join(releaseDirectory, latestChromeZip);
  if (existsSync(latestZipPath)) {
    try {
      compareZipWithDist(latestZipPath);
    } catch (error) {
      fail(`release/${latestChromeZip} cannot be verified: ${error.message}`);
    }
  }
}

function verifyBuildFreshness() {
  const manifest = JSON.parse(readText("dist/manifest.json"));
  const buildId = createBuildId({
    buildScriptPath: path.join(root, "scripts/build-content.mjs"),
    root,
    sourceDirectory: path.join(root, "src")
  });
  const expectedVersionName =
    `${expectedPackageVersion}+${buildId}`;

  if (manifest.version_name !== expectedVersionName) {
    fail(
      `dist is stale: version_name is ${manifest.version_name}; ` +
      `current source requires ${expectedVersionName}`
    );
  }
}

function verifyNoSecretArtifacts() {
  for (const filePath of walkFiles(path.join(root, "dist"))) {
    const relativePath = path.relative(path.join(root, "dist"), filePath);

    if (isSecretPath(relativePath)) {
      fail(`dist/${relativePath} must not be included in build output`);
    }
  }

  const releaseDirectory = path.join(root, "release");
  for (const fileName of listFiles(releaseDirectory).filter(name => name.endsWith(".zip"))) {
    try {
      for (const entryName of readZipEntries(path.join(releaseDirectory, fileName)).keys()) {
        if (isSecretPath(entryName)) {
          fail(`release/${fileName} must not include secret file: ${entryName}`);
        }
      }
    } catch (error) {
      fail(`release/${fileName} cannot be inspected for secrets: ${error.message}`);
    }
  }
}

runNodeScript("verify-locales.mjs");
runNodeScript("verify-manifest.mjs");
runNodeScript("qa-store-screenshot-copy.mjs");
runNodeScript("verify-store-media.mjs");
verifyBuildFreshness();
verifyReleaseZips();
verifyNoSecretArtifacts();

if (packageJSON.name !== "youtube-mix-blocker") {
  fail("package.json name must be youtube-mix-blocker");
}

if (!/^\d+\.\d+\.\d+$/.test(packageJSON.version || "")) {
  fail("package.json version must use x.y.z");
}

if (packageJSON.license !== "GPL-3.0-only") {
  fail("package.json license must be GPL-3.0-only");
}

assertIncludes("README.md", "Chrome Web Store");
assertIncludes("README.md", "src/chrome/_locales");
assertIncludes("README.md", `${chromeLocales.length} Chrome locale bundles`);
assertIncludes("PRIVACY.md", "activeTab");
assertIncludes("PRIVACY.md", "storage");
assertIncludes("PRIVACY.md", "https://www.youtube.com/*");
assertIncludes("PRIVACY.md", "https://m.youtube.com/*");
assertIncludes("PRIVACY.md", "scripting");
assertIncludes("docs/chrome-web-store-privacy-form.md", "permission.scripting:");
assertIncludes("docs/chrome-web-store-privacy-form.md", "https://m.youtube.com/*");
assertIncludes("PRIVACY.md", "does not make network requests");
assertIncludes("PRIVACY.md", "Optional Uninstall Feedback");
assertIncludes("PRIVACY.md", "Formspree");
assertIncludes("PRIVACY.md", "chrome.storage.session");
assertIncludes("PRIVACY.md", "Copy page log");
assertIncludes("docs/diagnostics.md", "schemaVersion");
assertIncludes("docs/diagnostics.md", "chrome.storage.session");
assertIncludes("docs/storage-ownership.md", "chrome.storage.local");
assertIncludes("docs/storage-ownership.md", "`stats`");
assertIncludes("docs/storage-ownership.md", "`settings`");
assertIncludes("docs/storage-ownership.md", "tabDiagnostics:<tabId>");
const uninstallRuntime = "src/features/uninstall-feedback/background/runtime.js";
assertIncludes(uninstallRuntime, "FEEDBACK_URL");
assertIncludes(uninstallRuntime, "https://molodchyk.com/youtube-mix-blocker/uninstall/");
assertIncludes(uninstallRuntime, "chrome.runtime.setUninstallURL");
assertIncludes(uninstallRuntime, 'url.searchParams.set("source", "chrome")');
assertIncludes(uninstallRuntime, 'url.searchParams.set("version", chrome.runtime.getManifest().version)');
assertIncludes(uninstallRuntime, 'url.searchParams.set("lang", chrome.i18n.getUILanguage())');

for (const fileName of listFiles(path.join(root, "store-listing/chrome-web-store/listing")).filter(name => name.endsWith(".txt"))) {
  const relativePath = `store-listing/chrome-web-store/listing/${fileName}`;
  const content = readText(relativePath);

  if (!content.includes("GPL-3.0-only")) {
    fail(`${relativePath} must include the GPL-3.0-only store listing license`);
  }

  if (!content.includes("https://github.com/molodchyk/YouTubeMixBlocker")) {
    fail(`${relativePath} must include the GitHub source URL`);
  }
}

for (const relativePath of [
  "AMO_SOURCE_README.md",
  "scripts/build-amo-listing.mjs",
  "src/firefox",
  "dist-firefox",
  "store-listing/firefox-add-ons"
]) {
  assertMissing(relativePath);
}

for (const relativePath of [
  "docs/chrome-web-store-additional-fields.md",
  "docs/chrome-web-store-category.md",
  "docs/chrome-web-store-privacy-form.md",
  "docs/diagnostics.md",
  "docs/release-checklist.md",
  "docs/storage-ownership.md"
]) {
  if (!existsSync(path.join(root, relativePath))) {
    fail(`${relativePath} is required`);
  }
}

if (failures.length > 0) {
  console.error(failures.map(message => `- ${message}`).join("\n"));
  process.exit(1);
}

console.log("Release verification passed.");
