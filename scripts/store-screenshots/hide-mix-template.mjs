// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { escapeHTML, fileURL, htmlDocument, textScore } from "./template-helpers.mjs";

function slotOneLayout(copy) {
  const titleScore = textScore(copy.title);
  const bodyScore = textScore(copy.body);
  const bulletScore = Math.max(...copy.bullets.map(textScore));
  const noteBodyScore = textScore(copy.noteBody);

  return {
    titleSize: titleScore > 62 ? 34 : titleScore > 48 ? 38 : titleScore > 36 ? 41 : 45,
    bodySize: bodyScore > 128 ? 19 : bodyScore > 104 ? 21 : 24,
    bulletSize: bulletScore > 42 ? 17 : bulletScore > 32 ? 19 : 21,
    noteBodySize: noteBodyScore > 68 ? 17 : noteBodyScore > 54 ? 18 : 20,
    noteTitleSize: textScore(copy.noteTitle) > 32 ? 18 : 20
  };
}

export function renderHideMixCardsShot(copy, direction, locale, referenceImagePath, iconPath) {
  const layout = slotOneLayout(copy);

  return htmlDocument({
    title: copy.title,
    width: 1280,
    height: 800,
    direction,
    locale,
    body: `
      <main class="frame" style="--title-size: ${layout.titleSize}px; --body-size: ${layout.bodySize}px; --bullet-size: ${layout.bulletSize}px; --note-title-size: ${layout.noteTitleSize}px; --note-body-size: ${layout.noteBodySize}px;">
        <section class="copy-panel" data-layout-check="both" data-layout-name="slot01-copy-panel">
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

        <section class="visual-panel">
          <div class="reference-crop" aria-hidden="true">
            <img src="${fileURL(referenceImagePath)}" alt="">
          </div>
          <div class="note-card" data-layout-check="both" data-layout-name="slot01-note-card">
            <span class="dot"></span>
            <div>
              <strong>${escapeHTML(copy.noteTitle)}</strong>
              <p>${escapeHTML(copy.noteBody)}</p>
            </div>
          </div>
        </section>
      </main>
      <style>
        .frame {
          width: 1280px;
          height: 800px;
          padding: 50px 46px;
          background: #101114;
          display: grid;
          grid-template-columns: 473px 668px;
          gap: 47px;
          direction: ltr;
        }

        .copy-panel,
        .visual-panel {
          height: 700px;
          border: 2px solid #2e3440;
          border-radius: 24px;
        }

        .copy-panel {
          background: #171a20;
          padding: 48px 40px;
          display: flex;
          flex-direction: column;
          direction: ${direction};
        }

        .icon {
          width: 58px;
          height: 58px;
          margin-bottom: 62px;
        }

        h1 {
          margin: 0 0 45px;
          max-width: 370px;
          font-size: var(--title-size);
          line-height: 1.34;
          letter-spacing: 0;
          font-weight: 700;
          text-wrap: balance;
        }

        .body-copy {
          margin: 0;
          max-width: 350px;
          color: #f8fafc;
          font-size: var(--body-size);
          line-height: 1.28;
          overflow-wrap: anywhere;
        }

        .bullet-list {
          margin: auto 0 14px;
          padding: 0;
          list-style: none;
          display: grid;
          gap: 18px;
          font-size: var(--bullet-size);
          font-weight: 700;
        }

        .bullet-list li {
          min-height: 28px;
          display: flex;
          align-items: center;
          gap: 22px;
        }

        .dot {
          width: 19px;
          height: 19px;
          border-radius: 999px;
          background: #22c55e;
          flex: 0 0 auto;
        }

        .visual-panel {
          position: relative;
          background: #0b0d10;
          direction: ltr;
        }

        .reference-crop {
          position: absolute;
          left: 45px;
          top: 52px;
          width: 577px;
          height: 348px;
          overflow: hidden;
        }

        .reference-crop img {
          display: block;
          width: 1280px;
          height: 800px;
          transform: translate(-612px, -104px);
          transform-origin: top left;
        }

        .note-card {
          position: absolute;
          left: 45px;
          right: 45px;
          bottom: 116px;
          min-height: 128px;
          padding: 30px 32px;
          border: 2px solid #2e3440;
          border-radius: 22px;
          background: #121820;
          display: flex;
          align-items: flex-start;
          gap: 16px;
          direction: ${direction};
        }

        .note-card .dot {
          margin-top: 12px;
          width: 22px;
          height: 22px;
        }

        .note-card strong {
          display: block;
          margin-bottom: 10px;
          color: #5eead4;
          font-size: var(--note-title-size);
          line-height: 1.2;
          font-weight: 700;
          overflow-wrap: anywhere;
        }

        .note-card p {
          margin: 0;
          color: #f8fafc;
          font-size: var(--note-body-size);
          line-height: 1.25;
          overflow-wrap: anywhere;
        }

        [dir="rtl"] .copy-panel,
        [dir="rtl"] .note-card {
          text-align: start;
        }
      </style>
    `
  });
}
