// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { readFileSync } from "node:fs";
import { escapeHTML, fileURL, htmlDocument, textScore } from "./template-helpers.mjs";

function slotTwoCopyLayout(copy) {
  const titleScore = textScore(copy.title);
  const bodyScore = textScore(copy.body);
  const bulletScore = Math.max(...copy.bullets.map(textScore));

  return {
    titleSize: titleScore > 54 ? 36 : titleScore > 42 ? 40 : 45,
    bodySize: bodyScore > 150 ? 18 : bodyScore > 116 ? 21 : 24,
    bulletSize: bulletScore > 52 ? 17 : bulletScore > 40 ? 19 : 21,
    bulletGap: bulletScore > 52 ? 14 : 18
  };
}

function popupScreenshotLayout(messages) {
  const textValues = [
    messages.popupTitle,
    messages.popupStatus,
    messages.popupCurrentPage,
    messages.popupThisPage,
    messages.popupBlockedPlacements,
    messages.popupWatchSidebar,
    messages.popupEndScreen,
    messages.popupPageEvidence,
    messages.popupAllTime,
    messages.popupMixCardsBlocked,
    messages.popupMixUrlsCleaned,
    messages.popupAllTimeByArea,
    messages.popupRecommendations,
    messages.popupSearchResults,
    messages.popupTheme,
    messages.popupThemeSystem,
    messages.popupShowBadge,
    messages.popupShowDetails,
    messages.popupResetCounters
  ];
  const totalScore = textValues.reduce((total, value) => total + textScore(value), 0);
  const longestScore = Math.max(...textValues.map(textScore));
  const density = longestScore > 66 || totalScore > 640 ? 3 :
    longestScore > 54 || totalScore > 540 ? 2 :
      longestScore > 42 || totalScore > 440 ? 1 : 0;

  return {
    scale: [0.88, 0.84, 0.79, 0.74][density],
    fontSize: [14, 13.3, 12.5, 11.8][density],
    headingSize: [19, 18, 17, 16][density],
    sectionSize: [12, 11.5, 11, 10.5][density],
    primaryLabelSize: [15, 14.2, 13.4, 12.6][density],
    primaryValueSize: [42, 40, 37, 34][density],
    rowMinHeight: [26, 25, 24, 23][density],
    chipSize: [12, 11.5, 11, 10.5][density],
    panelPadding: [14, 13, 12, 11][density],
    mainPadding: [16, 15, 14, 13][density]
  };
}

export function renderPopupShot(
  copy,
  messages,
  direction,
  locale,
  { iconPath, popupCSSPaths }
) {
  const copyLayout = slotTwoCopyLayout(copy);
  const popupLayout = popupScreenshotLayout(messages);
  const popupCSS = popupCSSPaths
    .map(filePath => readFileSync(filePath, "utf8"))
    .join("\n");

  return htmlDocument({
    title: copy.title,
    width: 1280,
    height: 800,
    direction,
    htmlAttributes: " data-theme=\"dark\"",
    locale,
    body: `
      <main class="stage" style="--copy-title-size: ${copyLayout.titleSize}px; --copy-body-size: ${copyLayout.bodySize}px; --copy-bullet-size: ${copyLayout.bulletSize}px; --copy-bullet-gap: ${copyLayout.bulletGap}px; --popup-scale: ${popupLayout.scale}; --popup-font-size: ${popupLayout.fontSize}px; --popup-heading-size: ${popupLayout.headingSize}px; --popup-section-size: ${popupLayout.sectionSize}px; --popup-primary-label-size: ${popupLayout.primaryLabelSize}px; --popup-primary-value-size: ${popupLayout.primaryValueSize}px; --popup-row-min-height: ${popupLayout.rowMinHeight}px; --popup-chip-size: ${popupLayout.chipSize}px; --popup-panel-padding: ${popupLayout.panelPadding}px; --popup-main-padding: ${popupLayout.mainPadding}px;">
        <section class="copy-panel" data-layout-check="both" data-layout-name="slot02-copy-panel">
          <img class="icon" src="${fileURL(iconPath)}" alt="">
          <h1>${escapeHTML(copy.title)}</h1>
          <p class="body-copy">${escapeHTML(copy.body)}</p>
          <ul class="bullet-list">
            ${copy.bullets.map(item => `
              <li>
                <span class="dot"></span>
                <span>${escapeHTML(item)}</span>
              </li>
            `).join("")}
          </ul>
        </section>

        <section class="popup-panel" data-layout-check="both" data-layout-name="slot02-popup-panel">
          <div class="popup-canvas" dir="${direction}" data-layout-check="both" data-layout-name="slot02-popup-canvas">
            <main>
              <header>
                <h1>${escapeHTML(messages.popupTitle)}</h1>
                <p id="status">${escapeHTML(messages.popupStatus)}</p>
              </header>

              <section class="page-panel" aria-labelledby="currentPageHeading">
                <div class="section-label" id="currentPageHeading">${escapeHTML(messages.popupCurrentPage)}</div>
                <div class="page-primary">
                  <span>${escapeHTML(messages.popupThisPage)}</span>
                  <strong class="ltr-stable">5</strong>
                </div>
                <div class="page-secondary">
                  <span>${escapeHTML(messages.popupBlockedPlacements)}</span>
                  <strong class="ltr-stable">7</strong>
                </div>
                <div class="surface-chips">
                  <span class="surface-chip"><span>${escapeHTML(messages.popupWatchSidebar)}</span><strong class="ltr-stable">4</strong></span>
                  <span class="surface-chip"><span>${escapeHTML(messages.popupEndScreen)}</span><strong class="ltr-stable">3</strong></span>
                </div>
                <details class="page-debug">
                  <summary>${escapeHTML(messages.popupPageEvidence)}</summary>
                </details>
              </section>

              <section class="summary" aria-label="Summary">
                <div class="section-label">${escapeHTML(messages.popupAllTime)}</div>
                <div>
                  <span class="label">${escapeHTML(messages.popupMixCardsBlocked)}</span>
                  <strong class="ltr-stable">111</strong>
                </div>
                <div>
                  <span class="label">${escapeHTML(messages.popupMixUrlsCleaned)}</span>
                  <strong class="ltr-stable">2</strong>
                </div>
              </section>

              <section class="details" aria-label="Breakdown">
                <div class="section-label">${escapeHTML(messages.popupAllTimeByArea)}</div>
                <div>
                  <span>${escapeHTML(messages.popupRecommendations)}</span>
                  <strong class="ltr-stable">62</strong>
                </div>
                <div>
                  <span>${escapeHTML(messages.popupWatchSidebar)}</span>
                  <strong class="ltr-stable">38</strong>
                </div>
                <div>
                  <span>${escapeHTML(messages.popupEndScreen)}</span>
                  <strong class="ltr-stable">3</strong>
                </div>
                <div>
                  <span>${escapeHTML(messages.popupSearchResults)}</span>
                  <strong class="ltr-stable">8</strong>
                </div>
              </section>

              <section class="settings" aria-label="Settings">
                <label class="select-row">
                  <span>${escapeHTML(messages.popupTheme)}</span>
                  <select>
                    <option selected>${escapeHTML(messages.popupThemeSystem)}</option>
                  </select>
                </label>
                <label>
                  <input type="checkbox">
                  <span>${escapeHTML(messages.popupShowBadge)}</span>
                </label>
                <label>
                  <input type="checkbox" checked>
                  <span>${escapeHTML(messages.popupShowDetails)}</span>
                </label>
              </section>

              <button type="button">${escapeHTML(messages.popupResetCounters)}</button>
            </main>
          </div>
        </section>
      </main>
      <style>
${popupCSS}

        html,
        body {
          width: 1280px;
          height: 800px;
          margin: 0;
          overflow: hidden;
          background: #101114;
          color: #f4f7fa;
          font-family: "Segoe UI", Arial, "YmbScreenshotSans", "Noto Sans", sans-serif;
        }

        .stage {
          width: 1280px;
          height: 800px;
          padding: 50px 46px;
          display: grid;
          grid-template-columns: 473px 668px;
          gap: 47px;
          background: #101114;
          direction: ltr;
        }

        .copy-panel,
        .popup-panel {
          height: 700px;
          border: 2px solid #2e3440;
          border-radius: 24px;
        }

        .copy-panel {
          padding: 48px 40px;
          background: #171a20;
          display: flex;
          flex-direction: column;
          direction: ${direction};
        }

        .copy-panel .icon {
          width: 58px;
          height: 58px;
          margin-bottom: 62px;
        }

        .copy-panel h1 {
          margin: 0 0 42px;
          max-width: 385px;
          color: #f8fafc;
          font-size: var(--copy-title-size);
          line-height: 1.34;
          letter-spacing: 0;
          font-weight: 700;
          text-wrap: balance;
          overflow-wrap: anywhere;
        }

        .copy-panel .body-copy {
          max-width: 360px;
          margin: 0;
          color: #f8fafc;
          font-size: var(--copy-body-size);
          line-height: 1.28;
          overflow-wrap: anywhere;
        }

        .copy-panel .bullet-list {
          margin: auto 0 14px;
          padding: 0;
          list-style: none;
          display: grid;
          gap: var(--copy-bullet-gap);
          color: #f8fafc;
          font-size: var(--copy-bullet-size);
          font-weight: 700;
        }

        .copy-panel li {
          display: flex;
          align-items: center;
          gap: 22px;
          min-height: 28px;
        }

        .dot {
          width: 19px;
          height: 19px;
          border-radius: 999px;
          background: #22c55e;
          flex: 0 0 auto;
        }

        .popup-panel {
          background: #0b0d10;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: visible;
        }

        .popup-canvas {
          width: 400px;
          overflow: visible;
          border: 1px solid #303946;
          border-radius: 9px;
          background: var(--background);
          box-shadow: 0 18px 54px rgba(0, 0, 0, 0.45);
          color: var(--text-primary);
          font-size: var(--popup-font-size);
          transform: scale(var(--popup-scale));
          transform-origin: center;
        }

        .popup-canvas main {
          width: 100%;
          padding: var(--popup-main-padding);
        }

        .popup-canvas header {
          margin-bottom: 12px;
        }

        .popup-canvas h1 {
          font-size: var(--popup-heading-size);
        }

        .popup-canvas .section-label {
          font-size: var(--popup-section-size);
        }

        .popup-canvas .page-panel {
          padding: var(--popup-panel-padding);
        }

        .popup-canvas .page-primary span {
          font-size: var(--popup-primary-label-size);
        }

        .popup-canvas .page-primary strong {
          font-size: var(--popup-primary-value-size);
        }

        .popup-canvas .page-secondary,
        .popup-canvas .summary > div:not(.section-label),
        .popup-canvas .details > div:not(.section-label) {
          min-height: var(--popup-row-min-height);
        }

        .popup-canvas .surface-chip {
          font-size: var(--popup-chip-size);
        }

        .popup-canvas button {
          margin-top: 10px;
        }

        .ltr-stable {
          direction: ltr;
          unicode-bidi: isolate;
        }
      </style>
    `
  });
}
