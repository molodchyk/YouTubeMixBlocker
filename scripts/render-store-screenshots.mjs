// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromeLocales } from "./chrome-locales.mjs";
import { renderHideMixCardsShot } from "./store-screenshots/hide-mix-template.mjs";
import { renderPopupShot } from "./store-screenshots/popup-template.mjs";
import { renderBrowsingImagesShot } from "./store-screenshots/browsing-images-template.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const screenshotsDirectory = path.join(root, "store-listing/chrome-web-store/media/screenshots");
const manifestPath = path.join(screenshotsDirectory, "manifest.json");
const messagesDirectory = path.join(root, "src/chrome/_locales");
const popupCSSPaths = [
  "src/features/popup-shell/popup/shell.css",
  "src/features/diagnostics/popup/panel.css",
  "src/features/stats/popup/panel.css",
  "src/app/popup/popup.css"
].map(relativePath => path.join(root, relativePath));
const optionsCSSPaths = [
  "src/features/popup-shell/popup/shell.css",
  "src/app/options/options.css"
].map(relativePath => path.join(root, relativePath));
const iconPath = path.join(root, "src/icons/icon-128.png");
const windowsFontsDirectory = process.env.WINDIR ? path.join(process.env.WINDIR, "Fonts") : null;
const rtlLocales = new Set(["ar", "fa", "he", "ur"]);
const defaultChromePaths = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "google-chrome",
  "chrome",
  "chromium",
  "msedge"
].filter(Boolean);

function parseArgs(argv) {
  const args = {
    allLocales: false,
    allowCopyFallback: false,
    auditLayoutOnly: false,
    chromePath: null,
    keepHtml: false,
    layoutAudit: true,
    locales: ["en"],
    output: screenshotsDirectory,
    overwriteReferenceSlots: false,
    slots: null
  };

  for (const arg of argv) {
    if (arg === "--all-locales") {
      args.allLocales = true;
    } else if (arg === "--audit-layout-only") {
      args.auditLayoutOnly = true;
    } else if (arg === "--allow-copy-fallback") {
      args.allowCopyFallback = true;
    } else if (arg === "--keep-html") {
      args.keepHtml = true;
    } else if (arg === "--overwrite-reference-slots") {
      args.overwriteReferenceSlots = true;
    } else if (arg === "--skip-layout-audit") {
      args.layoutAudit = false;
    } else if (arg.startsWith("--chrome=")) {
      args.chromePath = arg.slice("--chrome=".length);
    } else if (arg.startsWith("--locales=")) {
      args.locales = arg.slice("--locales=".length).split(",").filter(Boolean);
    } else if (arg.startsWith("--output=")) {
      args.output = path.resolve(arg.slice("--output=".length));
    } else if (arg.startsWith("--slots=")) {
      args.slots = arg.slice("--slots=".length).split(",").filter(Boolean);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (args.allLocales) {
    args.locales = chromeLocales;
  }

  return args;
}

function findChrome(explicitPath) {
  const candidates = explicitPath ? [explicitPath] : defaultChromePaths;

  for (const candidate of candidates) {
    if (path.isAbsolute(candidate) && existsSync(candidate)) return candidate;

    try {
      execFileSync(candidate, ["--version"], { stdio: "ignore" });
      return candidate;
    } catch {
      // Keep checking candidates.
    }
  }

  throw new Error("Chrome or Edge was not found. Pass --chrome=<path> or set CHROME_PATH.");
}

function readJSON(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

const slotCopyCache = new Map();

function readSlotCopyDocument(slot) {
  if (!slot.copy) {
    throw new Error(`Screenshot slot ${slot.id} must define copy for template ${slot.template}.`);
  }

  const copyPath = path.resolve(screenshotsDirectory, slot.copy);
  if (slotCopyCache.has(copyPath)) return slotCopyCache.get(copyPath);
  if (!existsSync(copyPath)) {
    throw new Error(`Missing screenshot copy file for slot ${slot.id}: ${path.relative(root, copyPath)}`);
  }

  const copyDocument = readJSON(copyPath);
  slotCopyCache.set(copyPath, copyDocument);
  return copyDocument;
}

function readMessages(locale) {
  const fallback = readJSON(path.join(messagesDirectory, "en/messages.json"));
  const localePath = path.join(messagesDirectory, locale, "messages.json");
  const localized = existsSync(localePath) ? readJSON(localePath) : fallback;

  return new Proxy(localized, {
    get(target, key) {
      if (typeof key !== "string") return target[key];
      return target[key]?.message || fallback[key]?.message || key;
    }
  });
}

function readSlotCopy(slot, locale, fallbackLocale, allowFallback) {
  const copyDocument = readSlotCopyDocument(slot);
  const localeCopy = copyDocument.locales?.[locale];
  const fallbackCopy = copyDocument.locales?.[fallbackLocale];
  const slotCopy = localeCopy || (allowFallback && locale !== fallbackLocale ? fallbackCopy : null);

  if (!slotCopy) {
    throw new Error(`Missing screenshot copy for locale ${locale}, slot ${slot.id}.`);
  }

  const requiredStrings = requiredCopyStrings(slot);
  for (const key of requiredStrings) {
    if (typeof slotCopy[key] !== "string" || slotCopy[key].trim() === "") {
      throw new Error(`Screenshot copy ${locale}.${slot.id}.${key} must be a non-empty string.`);
    }
  }

  if (!Array.isArray(slotCopy.bullets) || slotCopy.bullets.length === 0) {
    throw new Error(`Screenshot copy ${locale}.${slot.id}.bullets must be a non-empty array.`);
  }

  return slotCopy;
}

function requiredCopyStrings(slot) {
  if (slot.template === "popup-current-page-counters") {
    return ["title", "body"];
  }

  return ["title", "body", "noteTitle", "noteBody"];
}

function createHTML(slot, renderData) {
  if (slot.template === "hide-youtube-mix-cards") {
    return renderHideMixCardsShot(
      renderData.copy,
      renderData.direction,
      renderData.locale,
      renderData.referenceImagePath,
      iconPath
    );
  }

  if (slot.template === "popup-current-page-counters") {
    return renderPopupShot(
      renderData.copy,
      renderData.messages,
      renderData.direction,
      renderData.locale,
      { iconPath, popupCSSPaths }
    );
  }

  if (slot.template === "browsing-images-controls") {
    return renderBrowsingImagesShot(renderData.messages, renderData.direction, renderData.locale, {
      iconPath,
      optionsCSSPaths
    });
  }

  throw new Error(`No renderer exists for screenshot template ${slot.template || slot.id}.`);
}

function parsePngHeader(filePath) {
  const buffer = readFileSync(filePath);
  if (buffer.length < 26 || buffer.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return null;

  return {
    bitDepth: buffer.readUInt8(24),
    colorType: buffer.readUInt8(25)
  };
}

function ensure24BitPng(filePath) {
  const png = parsePngHeader(filePath);
  if (!png || (png.bitDepth === 8 && png.colorType === 2)) return;

  const command = [
    "$path = Resolve-Path -LiteralPath $env:PNG_PATH;",
    "Add-Type -AssemblyName System.Drawing;",
    "$source = [System.Drawing.Image]::FromFile($path);",
    "$bitmap = New-Object System.Drawing.Bitmap $source.Width, $source.Height, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb);",
    "$graphics = [System.Drawing.Graphics]::FromImage($bitmap);",
    "$graphics.Clear([System.Drawing.Color]::Black);",
    "$graphics.DrawImage($source, 0, 0, $source.Width, $source.Height);",
    "$source.Dispose();",
    "$graphics.Dispose();",
    "$temp = \"$path.tmp.png\";",
    "$bitmap.Save($temp, [System.Drawing.Imaging.ImageFormat]::Png);",
    "$bitmap.Dispose();",
    "Move-Item -LiteralPath $temp -Destination $path -Force;"
  ].join(" ");

  execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command], {
    env: { ...process.env, PNG_PATH: filePath },
    stdio: "pipe"
  });
}

function renderWithChrome(chromePath, htmlPath, outputPath, width, height) {
  execFileSync(chromePath, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    `--window-size=${width},${height}`,
    `--screenshot=${outputPath}`,
    pathToFileURL(htmlPath).href
  ], {
    stdio: "pipe"
  });
}

function decodeAttribute(value) {
  return value
    .replaceAll("&quot;", "\"")
    .replaceAll("&amp;", "&")
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function auditLayout(chromePath, htmlPath, locale, slot) {
  const output = execFileSync(chromePath, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--run-all-compositor-stages-before-draw",
    "--virtual-time-budget=1000",
    "--dump-dom",
    pathToFileURL(htmlPath).href
  ], {
    encoding: "utf8",
    stdio: "pipe"
  });
  const match = output.match(/data-layout-audit="([^"]*)"/);

  if (!match) {
    throw new Error(`Layout audit report was not produced for ${locale} slot ${slot.id}.`);
  }

  const report = JSON.parse(decodeURIComponent(decodeAttribute(match[1])));
  if (report.failures?.length > 0) {
    const details = report.failures.map(failure => {
      return `${failure.name}: overflowX=${failure.overflowX}, overflowY=${failure.overflowY}, ` +
        `client=${failure.clientWidth}x${failure.clientHeight}, scroll=${failure.scrollWidth}x${failure.scrollHeight}, ` +
        `text="${failure.text}"`;
    }).join("; ");

    throw new Error(`Layout overflow in ${locale} slot ${slot.id} (${slot.file}): ${details}`);
  }
}

function validateRequestedLocales(locales) {
  const unknown = locales.filter(locale => !chromeLocales.includes(locale));
  if (unknown.length > 0) {
    throw new Error(`Unknown Chrome locale(s): ${unknown.join(", ")}`);
  }
}

function copyReferenceSlot(slot, locale, manifest, outputDirectory, overwriteReferenceSlots) {
  const sourcePath = path.join(screenshotsDirectory, manifest.fallbackLocale, slot.file);
  const outputPath = path.join(outputDirectory, slot.file);

  if (!existsSync(sourcePath)) {
    throw new Error(`Missing reference screenshot for slot ${slot.id}: ${path.relative(root, sourcePath)}`);
  }

  if (path.resolve(sourcePath) === path.resolve(outputPath)) {
    return "skipped";
  }

  if (existsSync(outputPath) && locale !== manifest.fallbackLocale && !overwriteReferenceSlots) {
    return "skipped";
  }

  copyFileSync(sourcePath, outputPath);
  ensure24BitPng(outputPath);
  return "copied";
}

const args = parseArgs(process.argv.slice(2));
const manifest = readJSON(manifestPath);
const selectedSlots = manifest.slots.filter(slot => !args.slots || args.slots.includes(slot.id));
const missingSlots = (args.slots || []).filter(slotId => !manifest.slots.some(slot => slot.id === slotId));

if (missingSlots.length > 0) {
  throw new Error(`Unknown screenshot slot(s): ${missingSlots.join(", ")}`);
}

validateRequestedLocales(args.locales);

const renderedSlots = selectedSlots.filter(slot => slot.mode === "render-template");
const chromePath = renderedSlots.length > 0 ? findChrome(args.chromePath) : null;
const tempDirectory = mkdtempSync(path.join(tmpdir(), "ymb-screenshots-"));
const referenceCopies = new Map();
let copiedCount = 0;
let auditedCount = 0;
let renderedCount = 0;
let skippedCount = 0;

function getReferenceImage(slot) {
  const sourcePath = path.join(screenshotsDirectory, manifest.fallbackLocale, slot.file);
  if (referenceCopies.has(slot.id)) return referenceCopies.get(slot.id);
  if (!existsSync(sourcePath)) {
    throw new Error(`Missing reference screenshot for slot ${slot.id}: ${path.relative(root, sourcePath)}`);
  }

  const copyPath = path.join(tempDirectory, `reference-${slot.id}.png`);
  copyFileSync(sourcePath, copyPath);
  referenceCopies.set(slot.id, copyPath);
  return copyPath;
}

try {
  for (const locale of args.locales) {
    const direction = rtlLocales.has(locale) ? "rtl" : "ltr";
    const outputDirectory = path.join(args.output, locale);
    let messages = null;

    if (!args.auditLayoutOnly) {
      mkdirSync(outputDirectory, { recursive: true });
    }

    for (const slot of selectedSlots) {
      if (slot.mode === "copy-reference") {
        if (args.auditLayoutOnly) {
          skippedCount += 1;
          continue;
        }

        mkdirSync(outputDirectory, { recursive: true });
        const result = copyReferenceSlot(slot, locale, manifest, outputDirectory, args.overwriteReferenceSlots);
        if (result === "copied") copiedCount += 1;
        if (result === "skipped") skippedCount += 1;
        continue;
      }

      if (slot.mode !== "render-template") {
        throw new Error(`Unknown screenshot slot mode for ${slot.id}: ${slot.mode}`);
      }

      const renderData = { direction, locale };
      if (slot.copy) {
        renderData.copy = readSlotCopy(slot, locale, manifest.fallbackLocale, args.allowCopyFallback);
      }
      if (slot.template === "hide-youtube-mix-cards") {
        renderData.referenceImagePath = getReferenceImage(slot);
      } else {
        messages ||= readMessages(locale);
        renderData.messages = messages;
      }

      const html = createHTML(slot, renderData);
      const htmlPath = path.join(tempDirectory, `${locale}-${slot.id}.html`);
      const outputPath = path.join(outputDirectory, slot.file);

      writeFileSync(htmlPath, html, "utf8");
      if (args.layoutAudit) {
        auditLayout(chromePath, htmlPath, locale, slot);
        auditedCount += 1;
      }

      if (!args.auditLayoutOnly) {
        mkdirSync(outputDirectory, { recursive: true });
        renderWithChrome(chromePath, htmlPath, outputPath, slot.width, slot.height);
        ensure24BitPng(outputPath);
        renderedCount += 1;
      }
    }
  }
} finally {
  if (!args.keepHtml) {
    rmSync(tempDirectory, { recursive: true, force: true });
  } else {
    console.log(`Kept generated HTML in ${tempDirectory}`);
  }
}

console.log(
  `Processed Chrome Web Store screenshots in ${args.output}: audited=${auditedCount}, rendered=${renderedCount}, copied=${copiedCount}, skipped=${skippedCount}.`
);
