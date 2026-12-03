// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const buildIdModulePath = fileURLToPath(import.meta.url);

function listFiles(directory) {
  const files = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFiles(entryPath));
    } else if (entry.isFile()) {
      files.push(entryPath);
    }
  }

  return files.sort();
}

export function createBuildId({
  buildScriptPath,
  root,
  sourceDirectory,
  additionalFiles = []
}) {
  const files = [
    ...listFiles(sourceDirectory),
    buildScriptPath,
    buildIdModulePath,
    ...additionalFiles
  ];
  const hash = createHash("sha256");

  for (const filePath of files) {
    hash.update(path.relative(root, filePath).replaceAll("\\", "/"));
    hash.update("\0");
    hash.update(readFileSync(filePath));
    hash.update("\0");
  }

  return hash.digest("hex").slice(0, 12);
}
