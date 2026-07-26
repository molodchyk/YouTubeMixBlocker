// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const windowsFontsDirectory = process.env.WINDIR
  ? path.join(process.env.WINDIR, "Fonts")
  : null;

export function escapeHTML(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function fileURL(filePath) {
  return pathToFileURL(filePath).href;
}

function localFontFace(weight, fileName) {
  if (!windowsFontsDirectory) return "";

  const fontPath = path.join(windowsFontsDirectory, fileName);
  if (!existsSync(fontPath)) return "";

  return `
    @font-face {
      font-family: "YmbScreenshotSans";
      src: url("${fileURL(fontPath)}") format("truetype");
      font-weight: ${weight};
      font-style: normal;
      font-display: block;
    }
  `;
}

function baseCSS(width, height, direction) {
  return `
    ${localFontFace(400, "NotoSans-Regular.ttf")}
    ${localFontFace(700, "NotoSans-Bold.ttf")}

    :root {
      color-scheme: dark;
      font-family: "Segoe UI", Arial, "YmbScreenshotSans", "Noto Sans", sans-serif;
      line-height: 1.25;
      text-rendering: geometricPrecision;
    }

    * { box-sizing: border-box; }
    html, body {
      width: ${width}px;
      height: ${height}px;
      margin: 0;
      overflow: hidden;
      background: #101114;
      color: #f8fafc;
    }

    body {
      direction: ${direction};
    }
  `;
}

function htmlLanguage(locale) {
  return locale.replace("_", "-");
}

export function htmlDocument({ body, direction, height, htmlAttributes = "", locale, title, width }) {
  return `<!doctype html>
<html lang="${escapeHTML(htmlLanguage(locale))}" dir="${direction}"${htmlAttributes}>
<head>
  <meta charset="utf-8">
  <title>${escapeHTML(title)}</title>
  <style>${baseCSS(width, height, direction)}</style>
</head>
<body>${body}${layoutAuditScript()}</body>
</html>`;
}

function layoutAuditScript() {
  return `<script>
    (() => {
      const failures = [];
      const checkedElements = [...document.querySelectorAll("[data-layout-check]")];

      for (const element of checkedElements) {
        const mode = element.getAttribute("data-layout-check") || "both";
        const overflowX = mode !== "vertical" && element.scrollWidth > element.clientWidth + 1;
        const overflowY = mode !== "horizontal" && element.scrollHeight > element.clientHeight + 1;

        if (!overflowX && !overflowY) continue;

        failures.push({
          name: element.getAttribute("data-layout-name") || element.className || element.tagName,
          mode,
          overflowX,
          overflowY,
          clientWidth: element.clientWidth,
          scrollWidth: element.scrollWidth,
          clientHeight: element.clientHeight,
          scrollHeight: element.scrollHeight,
          text: element.textContent.trim().replace(/\\s+/g, " ").slice(0, 160)
        });
      }

      document.documentElement.setAttribute("data-layout-audit", encodeURIComponent(JSON.stringify({ failures })));
    })();
  </script>`;
}

export function textScore(value) {
  return [...String(value)].reduce((score, char) => {
    if (/[\u0900-\u0d7f]/u.test(char)) return score + 1.7;
    if (/[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/u.test(char)) return score + 1.35;
    return score + 1;
  }, 0);
}
