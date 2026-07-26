// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDirectory, "..");
const releaseDirectory = path.join(root, "release");
const packageJSON = JSON.parse(
  await readFile(path.join(root, "package.json"), "utf8")
);
const packageFileName =
  `youtube-mix-blocker-chrome-${packageJSON.version}.zip`;
const packagePath = path.join(releaseDirectory, packageFileName);

await mkdir(releaseDirectory, { recursive: true });

for (const fileName of await readdir(releaseDirectory)) {
  if (/^youtube-mix-blocker-.*\.zip$/.test(fileName)) {
    await rm(path.join(releaseDirectory, fileName), { force: true });
  }
}

const command = [
  "Compress-Archive",
  "-Path",
  "'dist/*'",
  "-DestinationPath",
  "$env:YMB_PACKAGE_PATH"
].join(" ");

execFileSync(
  "powershell",
  ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command],
  {
    cwd: root,
    env: { ...process.env, YMB_PACKAGE_PATH: packagePath },
    stdio: "inherit"
  }
);

console.log(`Packaged release/${packageFileName}.`);
