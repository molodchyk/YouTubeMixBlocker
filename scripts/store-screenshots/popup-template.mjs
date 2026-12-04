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

export function renderPopupShot(
  copy,
  messages,
  direction,
  locale,
  { iconPath, popupCSSPaths }
) {
  const copyLayout = slotTwoCopyLayout(copy);
  const popupCSS = popupCSSPaths
    .map(filePath => readFileSync(filePath, "utf8").replace(/^@import.*$/gm, ""))
    .join("\n");
  const numbers = new Intl.NumberFormat(locale.replace("_", "-"));

  return htmlDocument({
    title: copy.title,
    width: 1280,
    height: 800,
    direction,
    htmlAttributes: " data-theme=\"dark\"",
    locale,
    body: `
      <main class="stage" style="--copy-title-size: ${copyLayout.titleSize}px; --copy-body-size: ${copyLayout.bodySize}px; --copy-bullet-size: ${copyLayout.bulletSize}px; --copy-bullet-gap: ${copyLayout.bulletGap}px;">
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
            <div class="popup-content">
              <header class="popup-header">
                <img class="brand-icon" src="${fileURL(iconPath)}" width="36" height="36" alt="">
                <div>
                  <h1>${escapeHTML(messages.popupTitle)}</h1>
                  <p class="popup-status" data-active>${escapeHTML(messages.popupStatus)}</p>
                </div>
              </header>

              <section class="page-panel" aria-labelledby="currentPageHeading">
                <div class="page-overview">
                  <div>
                    <h2 class="section-label" id="currentPageHeading">${escapeHTML(messages.popupCurrentPage)}</h2>
                    <div class="page-primary">
                      <span>${escapeHTML(messages.popupBlockedPlacements)}</span>
                      <strong>${numbers.format(7)}</strong>
                    </div>
                  </div>
                  <p class="cleaned-watch-link">${escapeHTML(messages.popupCleanedWatchLink)}</p>
                  <button class="report-button" type="button">${escapeHTML(messages.popupMarkMissed)}</button>
                </div>
                <details class="page-debug">
                  <summary class="drawer-heading">${escapeHTML(messages.popupPageEvidence)}</summary>
                </details>
              </section>

              <div class="blocking-controls" data-layout-check="horizontal">
                <button class="blocking-settings-shortcut" type="button">
                  <span>${escapeHTML(messages.blockingSettingsTitle)}</span>
                  <span id="blockingMode">${escapeHTML(messages.blockingModeStrict)}</span>
                </button>
                <div class="pause-controls">
                  <button id="pauseBlocking" type="button">${escapeHTML(messages.blockingPauseManual)}</button>
                  <details class="pause-options">
                    <summary aria-label="${escapeHTML(messages.blockingPauseOptionsLabel)}"></summary>
                  </details>
                </div>
              </div>

              <section class="summary" aria-labelledby="lifetimeHeading">
                <h2 class="section-label" id="lifetimeHeading">${escapeHTML(messages.popupAllTime)}</h2>
                <dl class="lifetime-metrics">
                  <div><dt>${escapeHTML(messages.popupMixCardsBlocked)}</dt><dd>${numbers.format(111)}</dd></div>
                  <div><dt>${escapeHTML(messages.popupMixUrlsCleaned)}</dt><dd>${numbers.format(2)}</dd></div>
                </dl>
                <section class="details" aria-labelledby="breakdownHeading">
                  <h3 class="section-label" id="breakdownHeading">${escapeHTML(messages.popupAllTimeByArea)}</h3>
                  <dl class="area-stats">
                    <div><dt>${escapeHTML(messages.popupRecommendations)}</dt><dd>${numbers.format(62)}</dd></div>
                    <div><dt>${escapeHTML(messages.popupWatchSidebar)}</dt><dd>${numbers.format(38)}</dd></div>
                    <div><dt>${escapeHTML(messages.popupEndScreen)}</dt><dd>${numbers.format(3)}</dd></div>
                    <div><dt>${escapeHTML(messages.popupSearchResults)}</dt><dd>${numbers.format(8)}</dd></div>
                  </dl>
                </section>
              </section>

              <details class="settings-drawer">
                <summary class="drawer-heading">${escapeHTML(messages.popupSettingsLabel)}</summary>
              </details>
            </div>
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
          padding: 36px 40px;
          background: #171a20;
          display: flex;
          flex-direction: column;
          direction: ${direction};
        }

        .copy-panel:lang(ko) {
          word-break: keep-all;
        }

        .copy-panel .icon {
          width: 58px;
          height: 58px;
          margin-bottom: 44px;
        }

        .copy-panel h1 {
          margin: 0 0 28px;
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
          margin: auto 0 8px;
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
          width: 360px;
          overflow: visible;
          border: 1px solid #303946;
          border-radius: 13px;
          background: var(--background);
          box-shadow: 0 18px 54px rgba(0, 0, 0, 0.45);
          color: var(--text-primary);
          font-size: 13px;
          line-height: 1.45;
        }

      </style>
      <script>
        const popup = document.querySelector(".popup-canvas");
        const availableHeight = popup.parentElement.clientHeight - 24;
        popup.style.zoom = Math.min(1.12, availableHeight / popup.offsetHeight);
      </script>
    `
  });
}
