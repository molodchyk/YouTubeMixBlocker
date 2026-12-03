// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { createHash } from "node:crypto";
import { unlinkSync, watch } from "node:fs";
import { lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outputDirectory = path.join(root, "dist-dev");
const workPath = path.join(root, ".dev-build");
await mkdir(workPath, { recursive: true });
const workDirectory = await realpath(workPath);
if (workDirectory !== await realpath(root) + path.sep + ".dev-build") {
  throw new Error("Development staging must stay inside the project.");
}
const lockPath = path.join(workDirectory, "watcher.pid");

async function claimWatcher() {
  try {
    await writeFile(lockPath, String(process.pid), { flag: "wx" });
    return true;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }

  const owner = await readFile(lockPath, "utf8");
  const pid = Number(owner);
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    if (error.code === "EPERM") return false;
    if (error.code !== "ESRCH") throw error;
  }

  if (await readFile(lockPath, "utf8") !== owner) return false;
  await unlink(lockPath);
  return claimWatcher();
}

async function publishedVersion() {
  const output = await lstat(outputDirectory).catch(error => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!output) return "";
  if (!output.isDirectory()) throw new Error("Expected a development build directory.");
  const version = (await readFile(path.join(outputDirectory, "dev-build.txt"), "utf8")).trim();
  if (!version.endsWith("-dev")) {
    throw new Error("Expected an existing development build in " + outputDirectory + ".");
  }
  return version;
}

async function rebuild(isCurrent) {
  const staging = await mkdtemp(path.join(workDirectory, "build-"));
  const candidate = path.join(staging, "candidate");
  const previous = path.join(staging, "previous");
  let previousInStaging = false;

  try {
    const builder = new URL("../build-content.mjs", import.meta.url);
    const revision = createHash("sha256").update(await readFile(builder)).digest("hex");
    builder.searchParams.set("revision", revision);
    const { buildChromeExtension } = await import(builder);
    const version = await buildChromeExtension(candidate, { development: true });
    const currentVersion = await publishedVersion();
    if (!isCurrent() || currentVersion === version) return;

    if (currentVersion) {
      await rename(outputDirectory, previous);
      previousInStaging = true;
    }

    try {
      await rename(candidate, outputDirectory);
      previousInStaging = false;
    } catch (error) {
      if (previousInStaging) {
        try {
          await rename(previous, outputDirectory);
          previousInStaging = false;
        } catch (restoreError) {
          throw new AggregateError(
            [error, restoreError],
            "Could not restore the development build. Previous build saved at " + previous
          );
        }
      }
      throw error;
    }
    console.log("Development build " + version + " is ready in " + outputDirectory);
  } finally {
    if (!previousInStaging && path.dirname(staging) === workDirectory) {
      await rm(staging, { recursive: true });
    }
  }
}

function startWatcher() {
  let timer;
  let revision = 0;
  let queued = Promise.resolve();
  let stopped = false;

  function scheduleBuild() {
    revision++;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const expectedRevision = revision;
      const isCurrent = () => !stopped && revision === expectedRevision;
      queued = queued.then(async () => {
        if (isCurrent()) await rebuild(isCurrent);
      }).catch(error => console.error("Development build failed:", error.message));
    }, 180);
  }

  const watchers = [
    watch(path.join(root, "src"), { recursive: true }, scheduleBuild),
    watch(path.join(root, "scripts"), (_event, fileName) => {
      if (!fileName || fileName === "build-content.mjs") scheduleBuild();
    }),
    watch(path.join(root, "scripts/dev"), (_event, fileName) => {
      if (!fileName || fileName === "background.js") scheduleBuild();
    }),
    watch(root, (_event, fileName) => {
      if (fileName === "package.json") scheduleBuild();
    })
  ];

  function stop() {
    stopped = true;
    clearTimeout(timer);
    watchers.forEach(watcher => watcher.close());
  }

  for (const watcher of watchers) {
    watcher.on("error", error => {
      console.error("Development watcher stopped:", error.message);
      process.exitCode = 1;
      stop();
    });
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  console.log("Watching source changes. Load unpacked from " + outputDirectory);
  scheduleBuild();
}

if (await claimWatcher()) {
  process.once("exit", () => {
    try {
      unlinkSync(lockPath);
    } catch (error) {
      if (error.code !== "ENOENT") console.error(error.message);
    }
  });
  startWatcher();
} else {
  console.log("The development watcher is already running for " + outputDirectory);
}
