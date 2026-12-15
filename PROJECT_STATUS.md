# Project Status

This file tracks what the Chrome extension is currently supposed to do, what is implemented, what has been tested, and what still needs attention.

## 1.8.1 checks on 15 December 2026

The previous layout could split both **Estricto** and **Personalizado** at 320 CSS pixels even when there was no horizontal overflow. Measuring word positions in the packaged popup and settings reproduced this in both Spanish catalogs. The revised layout lets buttons wrap and uses the font’s own line height. The settings arrow stays at the end of the row in both text directions.

The layout check exercised all 69 catalogs at 320, 360, 384 and 720 CSS pixels with two or three modes visible. It checked the selected state, word boundaries, button bounds and touch target size. Scripts that normally allow breaks between characters were checked for overflow separately. All 2,208 cases passed in Chromium 159. These measurements use the packaged HTML and CSS with local test data.

Filtering, permissions and storage are unchanged from 1.8.0. The comparison covered every file in the extension package.

## 1.8.0 checks on 15 December 2026

Mobile YouTube support uses the exact optional site `https://m.youtube.com/*` and the optional scripting permission. The required desktop matches, API permissions and site access stay the same as in 1.7.0. The automated checks cover grant, cancellation, revocation, startup registration, a tab navigating during a grant and duplicate script injection.

A reduced replay of 100 recorded mobile search results across five language settings kept all 96 individual videos and recognized all four Mixes. A rule based on radio links alone would have lost 95 of the videos. Three pairs had identical song and Mix links. The replay simulates the layout and missing-thumbnail transitions. It cannot measure how common those results are on YouTube.

Chrome for Testing 159 returned the same permission warning for 1.7.0 and 1.8.0. A build with a required mobile host added that host to the warning. A same-ID unpacked reload kept the extension enabled, with the original counters, dark theme and image preferences. The desktop toolbar did not prompt for mobile access. The mobile site remained untouched before a grant. This exercise cannot by itself predict the result of a signed store update.

The toolbar access row fit both tested widths across 69 locales. With a pre-granted test manifest, Chrome registered only the two mobile scripts. On local fixtures, Open video kept the 45-second start. The mobile Autoplay preference left playlist playback and ordinary recommendations intact.

Isolated Chrome upgrades from 1.5.4 and 1.6.3 also retained the counters and appearance. Chrome 159 and Opera 142 both reproduced two cases with 1.7.0. A reused search card stayed hidden after its last Mix label disappeared, and a card moved into the playback queue remained hidden. In 1.8.0 the first card became visible without another insertion, and the second stayed visible in the queue. Returning it to the feed restored filtering. These tests used local pages.

On a physical Android 17 phone running Vivaldi 8.3, the German popup loaded the counters and preset before and after the site grant. Declining left mobile access off. Allowing on a second attempt prompted only for m.youtube.com and applied the rules to the current page without a reload. The same ordinary video with “Mix” in its title stayed visible, while the popup reported one hidden radio card. On a second search and a return to the first, the browser remembered the grant. Blocking settings opened directly. This signed-out test used the unpacked release files and the native browser UI.

In an isolated Chromium 158 guest, two locally signed 1.7.0 installations updated to 1.8.0. Each pair kept its own ID and used a local update URL. All 83 non-manifest files matched the corresponding release packages. The optional build stayed enabled with its desktop-only grants, counters, theme and image settings. An absent end-screen count initialized to zero. The same test with the mobile host required switched the extension off. Chromium recorded `DISABLE_PERMISSIONS_INCREASE` only for that build. The test used Chromium's external installation flow and test keys. It did not use a Google store-to-store update.

Android playback was checked separately. In Vivaldi, an earlier test build kept 39 individual videos visible on each of two searches, filtered both radio cards and played a timed link from 45 to 67 seconds without the Mix queue. The final package has byte-identical playback and image scripts. Its popup and background message check were tested on the physical phone. Firefox for Android opened the expected song with the same shortcut code, and a replay of the final bundled Chrome popup returned the same mobile video URL. A final uninterrupted Vivaldi playback run ended early when the test machine ran low on memory.

## 1.7.0 checks on 15 December 2026

Chrome 159 reproduced the loss of the start time and a temporary thumbnail change hiding an ordinary search result on 1.6.3. In the 1.7.0 local fixture the same result stayed visible, a later explicit Mix marker hid it and the toolbar opened the individual watch URL at 45 seconds. Two-tab badge updates, custom-rule restoration, issue marking and a local report copy also passed. All 69 Chrome runtime catalogs passed the popup and settings layout checks.

The recorded search replay covers 115 earlier observations across 99 videos in Spanish, Latin American Spanish and English. The missing-action transition and explicit Mix controls are simulated. The replay does not establish how frequently this happens on YouTube.

Opera 142 exercised the video shortcut, timestamp, issue mark, report, badge changes and custom presets across separate runs. Longer automation sessions sometimes lost their connection. Store moderation is independent of these local checks.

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
- Keep Chrome runtime locale bundles and Chrome Web Store listing files complete for the 69 supported locales.
- Open an optional Chrome post-uninstall feedback page without sending identifiers, local counters, settings, YouTube URLs, or browsing data.

## Feature Matrix

| Feature | Intended | Implemented | Tested | Notes |
|---|---:|---:|---:|---|
| Block Mix cards on search results | Yes | Yes | Chromium, Brave and Vivaldi engine fixtures, 3 December 2026 | Dev build `1.5.4+9cdd839864f9-dev` recognized a legacy playlist-shaped Mix and an explicit semantic card. Live public search retained ordinary video results. |
| Block Mix cards on recommendations | Yes | Yes | Chromium and Opera fixtures, 12 December 2026 | Soft-collapses the outer `ytd-rich-item-renderer` while preserving YouTube's ordering. |
| Block Mix cards in watch-page sidebar | Yes | Yes | Chrome manually verified | Soft-collapses sidebar Mix renderers instead of removing them so YouTube continuation loading does not leave stuck spinners. |
| Preserve Home's card and shelf order | Yes | Yes | Chromium and Opera fixtures, 12 December 2026 | Leaves filling and ordering to YouTube as thumbnails and previews load. |
| Block Mix cards added after page load | Yes | Yes | Chromium, Brave and Vivaldi engine fixtures, 3 December 2026 | Dev build `1.5.4+9cdd839864f9-dev` hid a Mix inserted after page load and restored the same card when its link became an ordinary video link. |
| Clean watch URLs | Yes | Yes | Browser fixtures and live Chromium, 3 December 2026 | The browser navigation event cleaned a same-document Mix route. A live watch URL retained its video and timestamp. |
| Popup all-time counters | Yes | Yes | Chromium toolbar fixture | Tracks total blocked Mix cards, surface breakdown, and cleaned Mix URLs; updates live while popup is open. |
| Per-page diagnostic log | Yes | Yes | Unit tests and Chromium toolbar fixture | Schema v2 records build/environment, card evidence, decisions, URL cleanup, scan health, capture results, issue markers, and retention. The popup exposes a local copy and a feedback email draft. |
| Optional current-page badge counter | Yes | Yes | Chromium toolbar fixture | Disabled by default. Resets on full page loads and YouTube SPA navigation. |
| Popup theme mode | Yes | Yes | Chromium toolbar fixture | Supports system, light, and dark modes. |
| Chrome runtime locale bundles | Yes | Yes | JSON and layout checks | Chrome has 69 locale bundles. The checks cover message keys, placeholders, and layout. |
| Chrome Web Store long-description files | Yes | Yes | Package verification | Source files cover all 69 Chrome locales. |
| Optional Chrome uninstall feedback page | Yes | Yes | Syntax checked | Opens `https://molodchyk.com/youtube-mix-blocker/uninstall/` with only source, version, and UI-language parameters. |
| Chrome build target | Yes | Yes | Syntax checked | `npm run build` outputs `dist/`. |
| Individual blocking controls | Yes | Yes | Isolated Chromium, 3 December 2026 | The popup opens Blocking settings. Strict defaults, live card restoration on four surfaces, link cleanup with a timestamp, and ordinary playlist preservation passed on fixtures. |
| Timed pause and early resume | Yes | Yes | Isolated Chromium, 3 December 2026 | Dev build `1.5.4+3d60c5650225-dev` restored cards across all four surfaces and preserved Mix links during the pause. The popup and open tabs resumed at the deadline. Early resume kept the saved choices and did not add duplicate placements. |
| Open an individual video from a hidden card | Yes | Yes | Native Chromium toolbar, 3 December 2026 | The popup opened the plain watch URL in a new tab. A card without an identifiable video offered no recovery link. |
| Pause under a managed settings lock | Yes | Yes | Native Alpine Chromium 158, 3 December 2026 | Build `1.5.4+e8dd0f5d88cd` ended an active pause when a prepared lock took effect. Both types of lock hid the pause control and rejected new requests. A signed update preserved the administrator lock. |
| Show, blur or hide browsing images | Yes | Yes | Chromium and Brave, 3 December 2026 | Dev build `1.5.4+d7e5fb9a3d09-dev` applied the chosen mode to thumbnails, previews, Playables and end-screen artwork in open tabs and on reload. Live Chromium verification covered the Playables artwork and its decorative background. |
| Clean links only | Yes | Yes | Chromium and Brave, 3 December 2026 | The preset restored Mix cards, kept link cleanup active, and preserved timestamps in the resulting standalone watch URL. |
| Keep YouTube Autoplay off | Yes | Yes | Chromium and Brave, 3 December 2026 | The optional preference toggled the native switch on standalone watch pages. A Chromium run on live YouTube observed the switch change from on to off. Fixtures covered playlist navigation and opt-out. |
| Preserve ordinary songs and playback queues | Yes | Yes | Chromium, Brave and Vivaldi engine fixtures, 3 December 2026 | A plain companion action kept the matching song visible. Collection links, fragments and external targets could coexist with hidden Mixes. The search scan examined seven links in the fixture where the earlier build examined 1,208. |
| Pause until resumed and optional playlist cards | Yes | Yes | Chromium toolbar and browser fixtures, 3 December 2026 | The pause survived reopening the popup. The playlist option hid a regular playlist card while an individual song linked from the same playlist stayed visible. |
| Managed pause and playlist rule | Yes | Yes | Native Alpine Chromium 158 and Windows Chromium 159, 3 December 2026 | Build `1.5.4+94df58001469` canceled manual pause during the prepared force-install transition. Fresh policy and signed update kept the locked playlist choice. Windows managed storage delivered all six booleans to build `1.5.4+d5659aa1a49b`. |
| Lock choices on force-install | Yes | Yes | Native Alpine Chromium 158, 3 December 2026 | For source build `1.5.4+79fd907c9cfd`, native policy promoted an editable signed install to a force-install and froze all five chosen rules. Fresh policy deployment applied the administrator rules. A signed update from test version `1.5.4.1` to `1.5.4.2` preserved the administrator lock. Each locked state rejected an edit. |
| Native Chrome policy on Windows | Yes | Yes | Isolated Chromium 159, 3 December 2026 | The published `1.5.4+3059a950766a` installed through the native `ExtensionInstallForcelist` policy and Chrome disabled its on/off switch. The current build read both managed policy values with their exact types. Chromium rejected the locally signed candidate as an off-store force-install on the unmanaged host. |

## Confirmed Working

- A Home fixture held ordinary cards and section shelves in place through 20 thumbnail changes. The build retained the tested ordinary video when YouTube temporarily hid its standalone thumbnail link.
- Chrome watch-page sidebar Mix blocking no longer leaves a stuck continuation spinner after scrolling newly loaded sidebar videos.
- Source modularization builds into `dist/content.js`.
- `dist/content.js`, `dist/background.js`, and `scripts/build-content.mjs` pass syntax checks.
- `dist/manifest.json` parses as valid JSON.
- Locale `messages.json` files parse as valid JSON.
- `src/chrome/_locales/` is copied into `dist/_locales/` by the build script.
- `npm run verify:locales` checks bundle and listing-file coverage for all 69 locales.
- Pure Mix URL and diagnostic-state tests pass with `npm test`.
- Import-graph and source-structure audits run through `npm run verify:imports` and `npm run audit:structure`.
- On 3 December 2026, the unpacked `1.5.4+9cd9cb12cd22` build displayed the
  current page count and cleaned-link indicator in a native Chromium toolbar
  popup on a YouTube watch fixture. The report actions appeared after capture,
  the exported JSON included both issue types, and the email link contained a
  generic subject and prompt. The saved theme, badge, and area breakdown applied
  after a browser restart. The offsite popup showed lifetime statistics. The
  320 px layout check and all 88 tests in `npm run check` passed. The updated
  storefront popup template passed layout checks for all 66 locales.
- On 3 December 2026, a Home feed fixture showed that `1.5.4+9cd9cb12cd22`
  removed a loading card with an empty direct `#content`. The ordinary video
  added to that card never appeared. Build `1.5.4+49a19a2c6aa1` kept the same
  node in its original DOM position through loading, showed the resulting
  video, blocked a confirmed Mix, and brought ready cards ahead of the shelf
  in Chromium and Brave. In an instrumented 50-card layout pass, the geometry
  reads fell from 75 to 36 and computed-style reads from 76 to 36. The 12
  backfill cards kept their visual order.
- The same build kept 19 ordinary results visible in a live Chromium search
  and three in a live Brave 1.100.62 search for `lofi music`. On the sampled
  watch page, six Chromium and three Brave recommendations with radio URLs
  remained visible. A recommendation click in each browser loaded the selected
  video with the Mix removed. Both browsers passed the Home, search, sidebar
  and end-screen fixtures. Brave also passed the toolbar popup, diagnostic
  export and settings persistence checks. All 88 tests and the local ZIP
  passed `npm run check` and `npm run verify:release`.
  [Brave release used for testing](https://github.com/brave/brave-browser/releases/tag/v1.100.62)
- On 3 December 2026, build `1.5.4+e088d3c9d170` replaced the popup's
  system mail handoff with an expandable choice of Gmail and Outlook. Native
  toolbar clicks in clean Chromium and Brave profiles revealed both services
  and the selectable email address. Each service link opened a new browser tab
  with the developer address, generic subject and prompt. The live checks
  used signed-out profiles. All 88 tests and package verification passed.
- On 3 December 2026, `npm run dev` built into the stable `dist-dev/` folder.
  Chromium with Developer mode enabled reloaded the same unpacked extension
  and refreshed the active YouTube tab after a source edit. A syntax error
  kept the previous build active. The corrected edit took about 2.5 seconds
  to appear in the active tab. A background YouTube tab stayed on its
  existing document.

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

## Search and Music checks on 14 December 2026

Version 1.6.2 could hide a song before its duration loaded when both search
links opened a radio session for that video. On the Spanish Music page it
also hid 28 numbered editorial playlists and removed the queue when starting
a track. Both problems were reproduced in a signed-out browser.

With `1.6.3+0d7365fa7959`, all 162 ordinary radio-linked results observed
across Spanish, Latin American Spanish and English searches stayed visible.
All three Mix placements were hidden. Opening a song played the selected
video without starting a Mix. All 28 Music playlists stayed visible by
default, followed the optional playlist rule and kept the queue on playback.
The same build passed 112 automated tests and 69 runtime locale checks.

## Earlier investigations and open questions

- **Live watch-page reproduction, 3 December 2026.** On a public lofi watch
  page, isolated Chromium running `1.5.4+8300f0b06979` collapsed 19 of 20
  ordinary recommendations. The hidden lockups had single-video thumbnails
  and duration badges, with `RD...` on both the title and thumbnail URLs.
  Build `1.5.4+79aec9ce615d` kept the 19 cards in the layout. After dismissing
  the consent dialog in that isolated profile, clicking a preserved radio
  recommendation opened the matching video with `list` and `start_radio`
  removed. The player reached media ready state 4. The open signed-in search
  sample had 38 visible video cards and no radio links in the loaded DOM.
- A separate Chromium fixture reproduced a whole search section disappearing
  when the heuristic selected a broad parent for an unfamiliar link. The
  patched build preserved the section and ordinary home, search and sidebar
  cards. Genuine Mix fixtures passed on all three surfaces and the end screen.
  Manual capture kept the ordinary radio-linked video as context, and all 87
  automated tests passed.
- The 2 December 2026 report describes missing music videos on the Chrome
  1.5.4 home feed. A page log from the affected layout is still needed to
  determine what was hidden.
- On 3 December 2026, an isolated Chromium fixture derived from the July
  page log reproduced two issues on `1.5.4+3059a950766a`. One genuine Mix
  and its inline preview counted as two placements, and ordinary playlist
  collection styling produced a possible-miss record. The local build
  `1.5.4+8300f0b06979` counted one Mix, preserved the preview and ordinary
  video, and included the playlist as context in manual capture. Search,
  watch sidebar, end-screen and watch URL fixtures passed, along with all
  82 automated tests.

- Chrome 1.5.3 uninstall feedback contains a cluster of reports
  that ordinary songs and music videos are being blocked. Seven of 17 users
  selected `blocked_incorrectly`; four written reports explicitly describe
  broad music-video false positives. One additional report says Mixes remained
  visible while search results were removed. Use schema-v2 page diagnostics
  for remaining cases. The reports alone cannot establish which earlier
  layouts had the same causes as the cases reproduced above.
  The original submissions are in the private project archive.

## Missing / Planned

- Add sanitized DOM fixtures when user-provided page logs reveal a new YouTube renderer shape.
- Human-review first-pass Chrome Web Store translations before publishing.
- Verify the [managed settings lock](docs/managed-installation.md) with the new Chrome Web Store package on Windows. The local signed installation and update passed on Linux.
- Keep `CHANGELOG.md` updated when behavior changes.

## Project Structure Notes

- Compose runtime entry points in `src/app/`; keep behavior in feature-owned modules under `src/features/`.
- Put Chrome/DOM API boundaries in `src/platform/` and keep pure policy in feature `core/` modules.
- Edit Chrome extension locale metadata in `src/chrome/_locales/`.
- Run `npm run sync:chrome-locales` after changing generated Chrome locale additions or Chrome store listing footer shape.
- Run `npm run build` to regenerate the Chrome build in `dist/`.
- For ongoing testing, start `npm run dev` and load `dist-dev/` once.
- Keep Chrome Web Store long descriptions in `store-listing/chrome-web-store/` as paste-ready plain text.
- Keep observed YouTube DOM notes in `YOUTUBE_ELEMENTS.md`.
