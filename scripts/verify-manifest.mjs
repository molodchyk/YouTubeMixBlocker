// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STRICT_BLOCKING_RULES } from "../src/features/blocking-settings/core/model.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outputDirectory = path.join(root, "dist");
const failures = [];
const expectedRootEntries = [
  "_locales",
  "background.js",
  "browsing-images.css",
  "browsing-images.js",
  "content.js",
  "icon-128.png",
  "icon-16.png",
  "icon-64.png",
  "managed-blocking-schema.json",
  "manifest.json",
  "options",
  "popup"
];
const expectedManifestKeys = [
  "action",
  "background",
  "content_scripts",
  "default_locale",
  "description",
  "host_permissions",
  "icons",
  "manifest_version",
  "name",
  "optional_host_permissions",
  "optional_permissions",
  "options_ui",
  "permissions",
  "storage",
  "version",
  "version_name"
];
const forbiddenJavaScript = [
  { label: "eval()", pattern: /\beval\s*\(/ },
  { label: "new Function()", pattern: /\bnew\s+Function\s*\(/ },
  { label: "dynamic import()", pattern: /\bimport\s*\(/ },
  { label: "importScripts()", pattern: /\bimportScripts\s*\(/ },
  { label: "fetch()", pattern: /\bfetch\s*\(/ },
  { label: "XMLHttpRequest", pattern: /\bXMLHttpRequest\b/ },
  { label: "WebSocket", pattern: /\bWebSocket\b/ }
];

function fail(message) {
  failures.push(message);
}

function readJSON(filePath, label) {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    fail(`${label}: ${error.message}`);
    return null;
  }
}

function sortedKeys(value) {
  return Object.keys(value || {}).sort();
}

function assertDeepEqual(actual, expected, label) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    fail(
      `${label} must be ${JSON.stringify(expected)}; received ${JSON.stringify(actual)}`
    );
  }
}

function assertExactEntries(directory, expectedEntries, label) {
  if (!existsSync(directory) || !statSync(directory).isDirectory()) {
    fail(`${label} missing: ${path.relative(root, directory).replaceAll("\\", "/")}`);
    return;
  }

  const actualEntries = readdirSync(directory).sort();
  assertDeepEqual(actualEntries, [...expectedEntries].sort(), `${label} entries`);
}

function assertFile(relativePath, label) {
  const filePath = path.join(outputDirectory, relativePath);

  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    fail(`${label} missing: dist/${relativePath}`);
  }
}

function assertDirectory(relativePath, label) {
  const directoryPath = path.join(outputDirectory, relativePath);

  if (!existsSync(directoryPath) || !statSync(directoryPath).isDirectory()) {
    fail(`${label} missing: dist/${relativePath}`);
  }
}

function walkFiles(directory) {
  if (!existsSync(directory)) return [];

  const files = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...walkFiles(entryPath));
    } else if (entry.isFile()) {
      files.push(entryPath);
    }
  }

  return files.sort();
}

function verifyOutputShape() {
  assertExactEntries(outputDirectory, expectedRootEntries, "dist root");
  for (const page of ["popup", "options"]) {
    assertExactEntries(
      path.join(outputDirectory, page),
      ["css", "html", "js"].map(ext => page + "." + ext),
      "dist " + page
    );
  }

  for (const filePath of walkFiles(outputDirectory)) {
    const relativePath = path.relative(outputDirectory, filePath).replaceAll("\\", "/");

    if (relativePath.endsWith(".map")) {
      fail(`Source map must not be shipped: dist/${relativePath}`);
    }

    if (!relativePath.endsWith(".js")) continue;

    const source = readFileSync(filePath, "utf8");
    for (const forbidden of forbiddenJavaScript) {
      if (forbidden.pattern.test(source)) {
        fail(`Built JavaScript must not contain ${forbidden.label}: dist/${relativePath}`);
      }
    }
  }
}

function readPackageVersion() {
  let packageJSON;
  try {
    packageJSON = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf8")
    );
  } catch (error) {
    fail(`package.json could not be read: ${error.message}`);
    return null;
  }

  if (!/^\d+\.\d+\.\d+$/.test(packageJSON.version || "")) {
    fail("package.json must declare version as x.y.z");
    return null;
  }

  return packageJSON.version;
}

function verifyExtensionDocument(page) {
  const documentPath = path.join(outputDirectory, page, page + ".html");
  if (!existsSync(documentPath)) return;

  const html = readFileSync(documentPath, "utf8");
  const styleReferences = [...html.matchAll(/<link\b[^>]*\bhref=["']([^"']+)["']/gi)]
    .map(match => match[1]);
  const scriptReferences = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)]
    .map(match => match[1]);

  assertDeepEqual(styleReferences, [page + ".css"], page + " stylesheet references");
  assertDeepEqual(scriptReferences, [page + ".js"], page + " script references");

  if (!/<script\b[^>]*\btype=["']module["']/i.test(html)) {
    fail(`dist/${page}/${page}.html must load ${page}.js as a module`);
  }
}

function verifyManifest(manifest) {
  assertDeepEqual(sortedKeys(manifest), expectedManifestKeys, "Chrome manifest keys");
  assertDeepEqual(manifest.manifest_version, 3, "manifest_version");
  assertDeepEqual(manifest.name, "__MSG_appName__", "name");
  assertDeepEqual(manifest.description, "__MSG_appDescription__", "description");
  assertDeepEqual(manifest.default_locale, "en", "default_locale");
  assertDeepEqual(manifest.permissions, ["activeTab", "storage"], "permissions");
  assertDeepEqual(manifest.optional_permissions, ["scripting"], "optional_permissions");
  assertDeepEqual(
    manifest.optional_host_permissions, ["https://m.youtube.com/*"], "optional_host_permissions"
  );
  assertDeepEqual(manifest.storage, { managed_schema: "managed-blocking-schema.json" }, "storage");
  assertDeepEqual(manifest.options_ui, { page: "options/options.html", open_in_tab: true }, "options_ui");
  assertDeepEqual(
    manifest.host_permissions,
    ["https://www.youtube.com/*"],
    "host_permissions"
  );
  assertDeepEqual(
    manifest.background,
    { service_worker: "background.js", type: "module" },
    "background"
  );
  assertDeepEqual(
    manifest.action,
    {
      default_title: "__MSG_appName__",
      default_popup: "popup/popup.html"
    },
    "action"
  );
  assertDeepEqual(
    manifest.content_scripts,
    [
      {
        matches: ["*://www.youtube.com/*"],
        css: ["browsing-images.css"],
        js: ["browsing-images.js"],
        run_at: "document_start"
      },
      {
        matches: ["*://www.youtube.com/*"],
        js: ["content.js"]
      }
    ],
    "content_scripts"
  );
  assertDeepEqual(
    manifest.icons,
    {
      16: "icon-16.png",
      48: "icon-64.png",
      128: "icon-128.png"
    },
    "icons"
  );

  if (!/^\d+\.\d+\.\d+$/.test(manifest.version || "")) {
    fail(`Chrome manifest version must be x.y.z; received ${JSON.stringify(manifest.version)}`);
  }

  const packageVersion = readPackageVersion();
  if (packageVersion && manifest.version !== packageVersion) {
    fail(
      `dist/manifest.json version ${manifest.version} does not match ` +
      `package.json version ${packageVersion}`
    );
  }

  const expectedVersionName = new RegExp(
    `^${String(manifest.version).replaceAll(".", "\\.")}\\+[0-9a-f]{12}$`
  );
  if (!expectedVersionName.test(manifest.version_name || "")) {
    fail(
      `version_name must be ${manifest.version}+<12 lowercase hex build id>; ` +
      `received ${JSON.stringify(manifest.version_name)}`
    );
  }

  assertDirectory(`_locales/${manifest.default_locale}`, "Chrome default locale");

  for (const [size, iconPath] of Object.entries(manifest.icons || {})) {
    assertFile(iconPath, `Chrome ${size}px icon`);
  }

  assertFile(manifest.action?.default_popup || "", "Chrome popup");
  assertFile(manifest.options_ui?.page || "", "Chrome options");
  assertFile(manifest.background?.service_worker || "", "Chrome service worker");

  for (const [index, contentScript] of (manifest.content_scripts || []).entries()) {
    for (const stylePath of contentScript.css || []) {
      assertFile(stylePath, `Chrome content stylesheet ${index}`);
    }
    for (const scriptPath of contentScript.js || []) {
      assertFile(scriptPath, `Chrome content script ${index}`);
    }
  }

  if (manifest.browser_specific_settings) {
    fail("Chrome manifest must not include browser_specific_settings");
  }
}

verifyOutputShape();
verifyExtensionDocument("popup");
verifyExtensionDocument("options");

const policySchema = readJSON(
  path.join(outputDirectory, "managed-blocking-schema.json"),
  "managed blocking schema"
);
if (policySchema) {
  const { lockBlockingSettings, blockingRules } = policySchema.properties || {};
  assertDeepEqual(policySchema.type, "object", "managed schema type");
  assertDeepEqual(lockBlockingSettings?.type, "boolean", "lockBlockingSettings type");
  assertDeepEqual(blockingRules?.type, "object", "blockingRules type");
  assertDeepEqual(
    sortedKeys(blockingRules?.properties),
    sortedKeys(STRICT_BLOCKING_RULES),
    "blockingRules policy keys"
  );
  for (const [name, property] of Object.entries(blockingRules?.properties || {})) {
    assertDeepEqual(property.type, "boolean", name + " policy type");
  }
}

const manifest = readJSON(path.join(outputDirectory, "manifest.json"), "dist/manifest.json");
if (manifest) {
  verifyManifest(manifest);
}

if (failures.length > 0) {
  console.error(failures.map(message => `- ${message}`).join("\n"));
  process.exit(1);
}

console.log("Manifest and Chrome build-output verification passed.");
