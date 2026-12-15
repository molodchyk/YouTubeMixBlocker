// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDirectory, "..");
const packageJSON = JSON.parse(
  await readFile(path.join(root, "package.json"), "utf8")
);
// Check the permission boundary before creating an upload. The packager also
// compares every entry against dist before it archives any previous version.
execFileSync(process.execPath, [path.join(scriptDirectory, "verify-manifest.mjs")], {
  cwd: root, stdio: "inherit"
});
execFileSync(
  "pwsh",
  ["-NoProfile", "-NonInteractive", "-File", path.join(scriptDirectory, "release", "package-chrome.ps1"),
    "-Version", packageJSON.version],
  { cwd: root, stdio: "inherit" }
);
