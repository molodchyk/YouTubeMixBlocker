// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { createBuildId } from "./release/build-id.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(scriptPath), "..");
const sourceDirectory = path.join(root, "src");
const developmentWorker = path.join(root, "scripts/dev/background.js");
const developmentWatcher = path.join(root, "scripts/dev/watch.mjs");
const banner = [
  "// SPDX-License-Identifier: GPL-3.0-only",
  "// Copyright (C) 2023-2026 Oleksandr Molodchyk"
].join("\n");

function createManifest(version, buildId, development) {
  const name = development ? "YouTube Mix Blocker (Dev)" : "__MSG_appName__";
  const permissions = ["activeTab", "storage"];
  if (development) permissions.push("alarms");

  return {
    manifest_version: 3,
    name,
    version,
    version_name: version + "+" + buildId + (development ? "-dev" : ""),
    default_locale: "en",
    permissions,
    storage: { managed_schema: "managed-blocking-schema.json" },
    host_permissions: ["https://www.youtube.com/*"],
    background: {
      service_worker: development ? "dev-background.js" : "background.js",
      type: "module"
    },
    action: {
      default_title: name,
      default_popup: "popup/popup.html"
    },
    options_ui: {
      page: "options/options.html",
      open_in_tab: true
    },
    content_scripts: [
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
    description: "__MSG_appDescription__",
    icons: {
      16: "icon-16.png",
      48: "icon-64.png",
      128: "icon-128.png"
    }
  };
}

async function bundleJavaScript(entryPoint, outfile, format, environment) {
  await build({
    entryPoints: [entryPoint],
    outfile,
    bundle: true,
    format,
    platform: "browser",
    target: "chrome120",
    legalComments: "none",
    minify: false,
    sourcemap: false,
    define: { "process.env.NODE_ENV": JSON.stringify(environment) },
    banner: { js: banner }
  });
}

export async function buildChromeExtension(outputDirectory, { development = false } = {}) {
  const { version } = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
  const buildId = createBuildId({
    buildScriptPath: scriptPath,
    root,
    sourceDirectory,
    additionalFiles: development ? [developmentWorker, developmentWatcher] : []
  });
  const manifest = createManifest(version, buildId, development);
  const environment = development ? "development" : "production";
  await Promise.all(["popup", "options"].map(page => (
    mkdir(path.join(outputDirectory, page), { recursive: true })
  )));

  await Promise.all([
    bundleJavaScript(
      path.join(sourceDirectory, "features/browsing-images/content/index.js"),
      path.join(outputDirectory, "browsing-images.js"),
      "iife",
      environment
    ),
    bundleJavaScript(
      path.join(sourceDirectory, "app/content/index.js"),
      path.join(outputDirectory, "content.js"),
      "iife",
      environment
    ),
    bundleJavaScript(
      path.join(sourceDirectory, "app/background/index.js"),
      path.join(outputDirectory, "background.js"),
      "esm",
      environment
    ),
    ...["popup", "options"].flatMap(page => [
      bundleJavaScript(
        path.join(sourceDirectory, "app", page, "index.js"),
        path.join(outputDirectory, page, page + ".js"),
        "esm",
        environment
      ),
      build({
        entryPoints: [path.join(sourceDirectory, "app", page, page + ".css")],
        outfile: path.join(outputDirectory, page, page + ".css"),
        bundle: true,
        minify: false,
        legalComments: "none"
      })
    ])
  ]);

  await Promise.all([
    cp(
      path.join(sourceDirectory, "features/browsing-images/content/browsing-images.css"),
      path.join(outputDirectory, "browsing-images.css")
    ),
    writeFile(
      path.join(outputDirectory, "manifest.json"),
      JSON.stringify(manifest, null, 2) + "\n"
    ),
    cp(
      path.join(sourceDirectory, "chrome/managed-blocking-schema.json"),
      path.join(outputDirectory, manifest.storage.managed_schema)
    ),
    ...["popup", "options"].map(page => cp(
      path.join(sourceDirectory, "app", page, page + ".html"),
      path.join(outputDirectory, page, page + ".html")
    )),
    ...["icon-16.png", "icon-64.png", "icon-128.png"].map(fileName => cp(
      path.join(sourceDirectory, "icons", fileName),
      path.join(outputDirectory, fileName)
    )),
    cp(
      path.join(sourceDirectory, "chrome/_locales"),
      path.join(outputDirectory, "_locales"),
      { recursive: true }
    )
  ]);

  if (development) {
    await cp(developmentWorker, path.join(outputDirectory, "dev-background.js"));
    await writeFile(path.join(outputDirectory, "dev-build.txt"), manifest.version_name + "\n");
  }
  return manifest.version_name;
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  const outputDirectory = path.join(root, "dist");
  await rm(outputDirectory, { recursive: true, force: true });
  const versionName = await buildChromeExtension(outputDirectory);
  console.log("Built dist/ for Chrome with ES modules (" + versionName + ").");
}
