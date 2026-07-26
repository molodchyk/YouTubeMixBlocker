// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(root, "src");
const scriptsRoot = path.join(root, "scripts");
const warnings = [];
const failures = [];
const folderLimits = { soft: 12, hard: 15 };
const scriptsRootLimits = { soft: 18, hard: 24 };

function relative(filePath) {
  return path.relative(root, filePath).replaceAll("\\", "/");
}

function isIgnored(filePath) {
  const name = relative(filePath);
  return name === "src/chrome/_locales" ||
    name.startsWith("src/chrome/_locales/");
}

function lineLimits(filePath) {
  const name = relative(filePath);

  if (/\.test\.(?:js|mjs)$/.test(name)) return { soft: 500, hard: 650 };
  if (/^src\/app\/[^/]+\/index\.js$/.test(name)) {
    return { soft: 150, hard: 250 };
  }
  if (name.includes("/core/")) return { soft: 300, hard: 600 };
  if (name.includes("/content/")) return { soft: 350, hard: 600 };
  if (name.includes("/popup/") && name.endsWith(".js")) {
    return { soft: 450, hard: 600 };
  }
  if (name.endsWith(".css")) return { soft: 500, hard: 650 };
  if (name.endsWith(".html")) return { soft: 350, hard: 500 };
  if (name.startsWith("scripts/")) return { soft: 450, hard: 600 };
  return { soft: 450, hard: 600 };
}

function auditFile(filePath) {
  if (isIgnored(filePath) || !/\.(css|html|js|mjs)$/.test(filePath)) return;

  const lineCount = readFileSync(filePath, "utf8").split(/\r?\n/).length;
  const limits = lineLimits(filePath);
  const message = `${relative(filePath)} has ${lineCount} lines`;

  if (lineCount > limits.hard) {
    failures.push(`${message}; hard limit is ${limits.hard}`);
  } else if (lineCount > limits.soft) {
    warnings.push(`${message}; soft target is ${limits.soft}`);
  }
}

function auditDirectory(directory, limits = folderLimits) {
  if (isIgnored(directory)) return;

  const entries = readdirSync(directory, { withFileTypes: true });
  const countableEntries = entries.filter(entry => entry.name !== "_locales");
  const message = `${relative(directory) || "src"} has ${countableEntries.length} entries`;

  if (countableEntries.length > limits.hard) {
    failures.push(`${message}; hard limit is ${limits.hard}`);
  } else if (countableEntries.length > limits.soft) {
    warnings.push(`${message}; soft target is ${limits.soft}`);
  }

  for (const entry of entries) {
    const childPath = path.join(directory, entry.name);
    if (entry.isDirectory()) auditDirectory(childPath);
    if (entry.isFile()) auditFile(childPath);
  }
}

auditDirectory(sourceRoot);
auditDirectory(scriptsRoot, scriptsRootLimits);

if (warnings.length > 0) {
  console.warn(warnings.map(message => `Warning: ${message}`).join("\n"));
}

if (failures.length > 0) {
  console.error(failures.map(message => `Error: ${message}`).join("\n"));
  process.exit(1);
}

console.log("Source and tooling structure audit passed.");
