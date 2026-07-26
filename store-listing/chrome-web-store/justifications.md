# Chrome Web Store Justifications

## Single Purpose

YouTube Mix Blocker has one purpose: to remove YouTube Mix recommendations from YouTube pages and clean YouTube Mix watch URLs so videos open as regular video links. It does not replace the feed, add recommendations, or change unrelated YouTube content.

## Permission Justifications

### activeTab

The activeTab permission is used only after the user opens the extension popup for the current YouTube tab. It lets the extension show page-specific counters and status and request bounded visible-card evidence when the user explicitly reports a missed Mix.

### storage

The storage permission saves local settings and counters plus bounded per-tab diagnostic evidence, including explicit missed-Mix captures. This data stays in the browser and is not automatically transmitted.

### Host Permission: https://www.youtube.com/*

The extension needs access to https://www.youtube.com/* because its single purpose is to work on YouTube pages. It detects YouTube Mix recommendations, removes those Mix cards from the page, and cleans Mix playlist parameters from YouTube watch URLs. It does not access any non-YouTube websites.

## Privacy / Data Use

The extension processes YouTube page URLs and visible page content locally to detect Mixes and retain bounded current-page diagnostics. Settings, counters, and diagnostics stay in the browser unless the user explicitly copies a page log; the extension does not sell or automatically transmit this data.

## Privacy Policy URL

https://github.com/molodchyk/YouTubeMixBlocker/blob/main/PRIVACY.md
