// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function verify(entryPoint, options = {}) {
  await build({
    absWorkingDir: root,
    entryPoints: [entryPoint],
    bundle: true,
    logLevel: "silent",
    platform: "browser",
    target: "chrome120",
    write: false,
    ...options
  });
}

await Promise.all([
  verify("src/features/browsing-images/content/index.js", { format: "iife" }),
  verify("src/app/content/index.js", { format: "iife" }),
  verify("src/app/background/index.js", { format: "esm" }),
  verify("src/app/popup/index.js", { format: "esm" }),
  verify("src/app/popup/popup.css"),
  verify("src/app/options/index.js", { format: "esm" }),
  verify("src/app/options/options.css")
]);

console.log("Import graph verification passed.");
