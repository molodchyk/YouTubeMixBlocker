// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import {
  cp,
  mkdir,
  readFile,
  rm,
  writeFile
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { createBuildId } from "./release/build-id.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(scriptPath), "..");
const sourceDirectory = path.join(root, "src");
const outputDirectory = path.join(root, "dist");
const packageJSON = JSON.parse(
  await readFile(path.join(root, "package.json"), "utf8")
);
const version = packageJSON.version;
const banner = [
  "// SPDX-License-Identifier: GPL-3.0-only",
  "// Copyright (C) 2023-2026 Oleksandr Molodchyk"
].join("\n");

function createManifest(buildId) {
  return {
    manifest_version: 3,
    name: "__MSG_appName__",
    version,
    version_name: `${version}+${buildId}`,
    default_locale: "en",
    permissions: ["activeTab", "storage"],
    host_permissions: ["https://www.youtube.com/*"],
    background: {
      service_worker: "background.js",
      type: "module"
    },
    action: {
      default_title: "__MSG_appName__",
      default_popup: "popup/popup.html"
    },
    content_scripts: [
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

async function bundleJavaScript(entryPoint, outfile, format) {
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
    banner: { js: banner }
  });
}

const buildId = createBuildId({
  buildScriptPath: scriptPath,
  root,
  sourceDirectory
});

await rm(outputDirectory, { recursive: true, force: true });
await mkdir(path.join(outputDirectory, "popup"), { recursive: true });

await Promise.all([
  bundleJavaScript(
    path.join(sourceDirectory, "app/content/index.js"),
    path.join(outputDirectory, "content.js"),
    "iife"
  ),
  bundleJavaScript(
    path.join(sourceDirectory, "app/background/index.js"),
    path.join(outputDirectory, "background.js"),
    "esm"
  ),
  bundleJavaScript(
    path.join(sourceDirectory, "app/popup/index.js"),
    path.join(outputDirectory, "popup/popup.js"),
    "esm"
  ),
  build({
    entryPoints: [path.join(sourceDirectory, "app/popup/popup.css")],
    outfile: path.join(outputDirectory, "popup/popup.css"),
    bundle: true,
    minify: false,
    legalComments: "none"
  })
]);

await Promise.all([
  writeFile(
    path.join(outputDirectory, "manifest.json"),
    `${JSON.stringify(createManifest(buildId), null, 2)}\n`
  ),
  cp(
    path.join(sourceDirectory, "app/popup/popup.html"),
    path.join(outputDirectory, "popup/popup.html")
  ),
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

console.log(`Built dist/ for Chrome with ES modules (build ${buildId}).`);
