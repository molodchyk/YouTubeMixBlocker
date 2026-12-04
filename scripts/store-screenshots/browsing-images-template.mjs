// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { readFileSync } from "node:fs";
import { escapeHTML, fileURL, htmlDocument } from "./template-helpers.mjs";

export function renderBrowsingImagesShot(messages, direction, locale, { iconPath, optionsCSSPaths }) {
  const optionsCSS = optionsCSSPaths
    .map(filePath => readFileSync(filePath, "utf8").replace(/^@import.*$/gm, ""))
    .join("\n");
  const modes = [
    { value: "normal", label: messages.browsingImagesShow },
    { value: "blur", label: messages.browsingImagesBlur },
    { value: "hide", label: messages.browsingImagesHide }
  ];

  return htmlDocument({
    title: messages.browsingImagesHeading,
    width: 1280,
    height: 800,
    direction,
    htmlAttributes: ' data-theme="dark"',
    locale,
    body: `
      <main class="images-stage" data-layout-check="both">
        <header class="options-header">
          <img class="brand-icon" src="${fileURL(iconPath)}" width="64" height="64" alt="">
          <div>
            <p>${escapeHTML(messages.popupTitle)}</p>
            <h1>${escapeHTML(messages.blockingSettingsTitle)}</h1>
          </div>
        </header>

        <section class="options-panel" aria-labelledby="imagesHeading" data-layout-check="both">
          <div class="browsing-images-row">
            <h2 id="imagesHeading">${escapeHTML(messages.browsingImagesHeading)}</h2>
            <select aria-labelledby="imagesHeading" aria-describedby="imagesHint">
              ${modes.map(({ value, label }) => `
                <option value="${value}" ${value === "blur" ? "selected" : ""}>${escapeHTML(label)}</option>
              `).join("")}
            </select>
          </div>
          <p id="imagesHint">${escapeHTML(messages.browsingImagesHint)}</p>
        </section>

        <div class="mode-previews" data-layout-check="both">
          ${modes.map(({ value, label }) => `
            <figure class="mode-preview" data-mode="${value}" data-layout-check="both">
              <div class="thumbnail" aria-hidden="true"><div class="landscape"></div></div>
              <figcaption>${escapeHTML(label)}</figcaption>
            </figure>
          `).join("")}
        </div>
      </main>
      <style>
        ${optionsCSS}

        body {
          inline-size: 1280px;
          block-size: 800px;
          background: radial-gradient(ellipse at 68% 0%, #233d32, #111b17 72%);
          font: 20px/1.45 "Segoe UI", "YmbScreenshotSans", "Noto Sans", sans-serif;
        }

        .images-stage {
          display: grid;
          align-content: center;
          gap: 34px;
          min-block-size: 800px;
          max-block-size: 800px;
          padding: 48px 80px;
        }

        .images-stage .options-header {
          gap: 21px;
          margin: 0;
        }

        .images-stage .options-header h1 {
          font-size: 43px;
        }

        .images-stage .options-panel {
          border-radius: 18px;
          padding: 23px 26px;
        }

        .images-stage .options-panel h2 {
          font-size: 26px;
        }

        .images-stage .browsing-images-row select {
          padding: 7px 14px;
          min-inline-size: 118px;
        }

        .mode-previews {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 22px;
        }

        .mode-preview {
          margin: 0;
          min-inline-size: 0;
          padding: 12px;
          border: 1px solid var(--border);
          border-radius: 18px;
          background: var(--panel);
        }

        .thumbnail {
          position: relative;
          overflow: hidden;
          aspect-ratio: 16 / 9;
          border-radius: 11px;
          background: #2c3430;
        }

        .landscape {
          position: absolute;
          inset: 0;
          background:
            radial-gradient(circle at 75% 31%, #ffe1a3 0 7%, transparent 7.5%),
            linear-gradient(173deg, #6ea2a9, #e0b98e 66%, #78a99e 67%, #3b7c77);
        }

        .landscape::after,
        .landscape::before {
          position: absolute;
          inset: 0;
          content: "";
          background: #315a52;
          clip-path: polygon(0 70%, 16% 43%, 31% 57%, 49% 35%, 69% 59%, 85% 47%, 100% 66%, 100% 73%, 0 73%);
        }

        .landscape::after {
          background: #253f38;
          clip-path: polygon(0 64%, 21% 76%, 46% 88%, 74% 97%, 100% 78%, 100% 100%, 0 100%);
        }

        [data-mode="blur"] {
          border-color: var(--accent-border);
        }

        [data-mode="blur"] .landscape {
          filter: blur(28px) saturate(0.25) brightness(0.68);
          clip-path: inset(0);
        }

        [data-mode="hide"] .landscape {
          opacity: 0;
        }

        .mode-preview figcaption {
          padding: 12px 6px 6px;
          font-size: 23px;
          font-weight: 650;
          text-align: center;
          overflow-wrap: anywhere;
        }
      </style>
    `
  });
}
