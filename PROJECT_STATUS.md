# Project Status

This file tracks what the Chrome extension is currently supposed to do, what is implemented, what has been tested, and what still needs attention.

## Intended Functionality

The extension is intended to:

- Block YouTube Mix cards on YouTube search results pages.
- Block YouTube Mix cards on YouTube recommendation surfaces.
- Block YouTube Mix cards in the sidebar recommendation column on watch pages.
- Clean YouTube watch URLs by removing Mix playlist parameters.
- Show optional popup counters for blocked Mix cards and cleaned Mix URLs.
- Show bounded local page diagnostics with exact decisions, scan health, issue markers, and voluntary export.
- Optionally show a per-page badge counter when the user enables it.
- Let the popup follow system theme by default, with optional light and dark modes.
- Keep Chrome runtime locale bundles and Chrome Web Store listing files complete for the tracked 66 Chrome visible locales, with human-reviewed translations added incrementally and explicit English fallback where a reviewed translation is unavailable.
- Open an optional Chrome post-uninstall feedback page without sending identifiers, local counters, settings, YouTube URLs, or browsing data.

## Feature Matrix

| Feature | Intended | Implemented | Tested | Notes |
|---|---:|---:|---:|---|
| Block Mix cards on search results | Yes | Yes | Needs retest | Blocks visible primary `list=RD` actions and explicit YouTube Mix renderers; a lone hidden or secondary RD link is retained and logged for diagnosis. |
| Block Mix cards on recommendations | Yes | Yes | Chrome manually verified | Soft-collapses the outer `ytd-rich-item-renderer` on the home grid and visually compacts the early feed rows without DOM reordering. |
| Block Mix cards in watch-page sidebar | Yes | Yes | Chrome manually verified | Soft-collapses sidebar Mix renderers instead of removing them so YouTube continuation loading does not leave stuck spinners. |
| Remove empty recommendation grid slots | Yes | Yes | Chrome manually verified | On the home page, removes truly empty `ytd-rich-item-renderer` shells and skips hidden/hollow rich items left by Mix blocking or ad blockers during early-row compaction. |
| Block Mix cards added after page load | Yes | Yes | Needs retest | Uses a `MutationObserver` because YouTube is a SPA. |
| Clean watch URLs | Yes | Yes | Needs retest | Redirects direct Mix watch URLs to the plain video URL and sanitizes YouTube SPA history writes. |
| Popup all-time counters | Yes | Yes | Needs retest | Tracks total blocked Mix cards, surface breakdown, and cleaned Mix URLs; updates live while popup is open. |
| Per-page diagnostic log | Yes | Yes | Automated tests; needs Chrome retest | Schema v2 records build/environment, pre-removal evidence, decisions/actions, URL cleanup, coalesced scan health, active missed-Mix viewport capture, communication health, issue markers, and explicit count/byte truncation in session storage. |
| Optional current-page badge counter | Yes | Yes | Needs retest | Disabled by default; resets on full page loads and YouTube SPA navigation. |
| Popup theme mode | Yes | Yes | Needs retest | Supports system, light, and dark modes. |
| Chrome runtime locale bundles | Yes | Yes | JSON validated | Chrome has 66 tracked locale bundles. Translation completeness varies; missing reviewed strings fall back to English. |
| Chrome Web Store long-description files | Yes | Yes | Needs human review | Plain text files exist for all 66 Chrome locales; existing reviewed translations are preserved, while detailed diagnostics disclosure stays in the privacy and reviewer documentation. |
| Optional Chrome uninstall feedback page | Yes | Yes | Syntax checked | Opens `https://molodchyk.com/youtube-mix-blocker/uninstall/` with only source, version, and UI-language parameters. |
| Chrome build target | Yes | Yes | Syntax checked | `npm run build` outputs `dist/`. |

## Confirmed Working

- Chrome home grid no longer leaves first rows with empty spaces after Mix cards are blocked.
- Chrome home-grid compaction remains smooth when scrolling by limiting visual `order` changes to the early feed rows and avoiding DOM reordering.
- Chrome home-grid compaction handles AdGuard-style hollow rich-item shells by treating non-visible or not-yet-hydrated rich items as unavailable backfill candidates.
- Chrome watch-page sidebar Mix blocking no longer leaves a stuck continuation spinner after scrolling newly loaded sidebar videos.
- Source modularization builds into `dist/content.js`.
- `dist/content.js`, `dist/background.js`, and `scripts/build-content.mjs` pass syntax checks.
- `dist/manifest.json` parses as valid JSON.
- Locale `messages.json` files parse as valid JSON.
- `src/chrome/_locales/` is copied into `dist/_locales/` by the build script.
- `npm run verify:locales` checks 66-locale bundle and listing-file coverage; it does not claim every string has a human-reviewed translation.
- Pure Mix URL and diagnostic-state tests pass with `npm test`.
- Import-graph and source-structure audits run through `npm run verify:imports` and `npm run audit:structure`.

## Needs Manual Testing

- Search results page:
  - Direct load of `https://www.youtube.com/results?...`.
  - Infinite scroll / newly loaded search result items.
  - YouTube SPA navigation into and away from search results.
  - Confirm ordinary music videos and non-Mix search results are never removed,
    even when YouTube associates them with an `RD...` radio playlist.

- Recommendations:
  - Home page recommendations.
  - Newly loaded recommendations after scrolling or navigating.
  - Confirm blocked Mixes do not leave empty rich-grid gaps in the first three visible rows.
  - Confirm aggressive scrolling to the feed bottom does not cause visible up/down scroll jumps while YouTube loads more items.
  - Confirm behavior with and without common ad blockers such as AdGuard.
  - Confirm non-Mix playlist/course cards with `list=PL...` are not blocked.
  - Confirm ordinary songs and music videos are not classified as Mix cards
    merely because a link or renderer contains an `RD...` playlist reference.

- Watch page sidebar recommendations:
  - Sidebar Mix cards rendered as `yt-lockup-view-model`.
  - Sidebar Mix cards rendered as older compact video renderer containers.
  - Confirm collapsing sidebar Mix cards does not affect the main video, player, description, comments, or playlist panel.

- Watch URL cleanup:
  - Direct load of a watch URL with `list=RD...`.
  - Direct load of a watch URL with both `list=RD...` and `start_radio`.
  - Confirm direct Mix watch URLs redirect to the plain video URL.
  - Confirm the main watch page content still loads after cleanup.
  - Browser back/forward navigation after cleanup.

- Extension packaging:
  - Load `dist/` as an unpacked extension in Chrome.
  - Confirm localized name/description appear for supported Chrome browser locales.
- Confirm Arabic, Persian, Hebrew, and Urdu popup UI gets `dir="rtl"`.
- Confirm Chrome opens `https://molodchyk.com/youtube-mix-blocker/uninstall/` after uninstall and includes only source, version, and UI-language parameters.

- Popup and badge:
  - Confirm the popup opens from the extension action.
  - Confirm all-time counters increase when Mix cards are removed.
  - Confirm counters update live while the popup is open and the page scrolls.
  - Confirm cleaned URL counter increases when a Mix watch URL is cleaned.
  - Confirm detailed breakdown can be hidden and shown again.
  - Confirm badge counter is hidden by default.
  - Confirm badge counter appears only after enabling it and only when current-page blocked count is greater than 0.
  - Confirm system, light, and dark popup theme modes render correctly.
  - Confirm reset counters asks for confirmation and clears totals.
  - Confirm the current-page panel is hidden outside `www.youtube.com`.
  - Confirm the current-page diagnostics remain visible as an explicit empty state when the count is zero on YouTube.
  - Mark an exact blocked card as incorrect and capture one visible missed Mix; immediately copy the log and verify that copy waits for the capture.
  - Verify a successful missed-Mix capture contains capture-local fingerprints and visible card evidence.
  - Repeat the same missed-Mix capture and confirm the same cards keep stable fingerprints rather than creating new unique candidates.
  - Confirm a normal `PL...` playlist titled “My Mix” remains context unless a separate authoritative Mix signal exists.
  - Verify an empty capture remains retryable and tells the user to scroll the Mix into view.
  - During capture, trigger a live counter update and confirm the pending button remains disabled until capture finishes.
  - Navigate during capture and confirm the result is reported as stale rather than being attached to the destination page.
  - Confirm a soft-hidden renderer recycled to an ordinary video becomes visible again, while a renderer recycled to a new `RD...` Mix is blocked and recorded.
  - Verify page logs contain build/session/environment/communication data and explicit dropped-event/candidate/byte-budget counts.

## Open Investigation

- High priority: Chrome 1.5.3 uninstall feedback contains a cluster of reports
  that ordinary songs and music videos are being blocked. Seven of 17 users
  selected `blocked_incorrectly`; four written reports explicitly describe
  broad music-video false positives. One additional report says Mixes remained
  visible while search results were removed. Schema-v2 page diagnostics are
  intended to distinguish expected Mix-card blocking from browser/DOM-specific
  false positives, missed candidates, and target-resolution mistakes before
  product behavior is changed.
  The original submissions are in the private project archive.

## Missing / Planned

- Add sanitized DOM fixtures when user-provided page logs reveal a new YouTube renderer shape.
- Human-review first-pass Chrome Web Store translations before publishing.
- Keep `CHANGELOG.md` updated when behavior changes.

## Project Structure Notes

- Compose runtime entry points in `src/app/`; keep behavior in feature-owned modules under `src/features/`.
- Put Chrome/DOM API boundaries in `src/platform/` and keep pure policy in feature `core/` modules.
- Edit Chrome extension locale metadata in `src/chrome/_locales/`.
- Run `npm run sync:chrome-locales` after changing generated Chrome locale additions or Chrome store listing footer shape.
- Run `npm run build` to regenerate the Chrome build in `dist/`.
- Load `dist/` in Chrome as the unpacked extension.
- Keep Chrome Web Store long descriptions in `store-listing/chrome-web-store/` as paste-ready plain text.
- Keep observed YouTube DOM notes in `YOUTUBE_ELEMENTS.md`.
