# Extension Specification

This document records Chrome behavior that should stay stable across releases, especially when YouTube changes its DOM.

## Goals

- Hide YouTube Mix recommendations from supported YouTube surfaces.
- Clean Mix watch URLs so videos open as regular watch URLs.
- Avoid breaking YouTube's own lazy loading, navigation, or continuation state.
- Preserve enough bounded, local evidence to explain every blocking decision and investigate missed or incorrect blocks.
- Keep Chrome runtime and Chrome Web Store listing localization explicit and reviewable.
- Open only an optional, privacy-scoped post-uninstall feedback page for Chrome users.

## Supported Surfaces

- Keep the required desktop matches unchanged. Request access to `https://m.youtube.com/*` and `scripting` together only when a user selects the named mobile grant. Show it directly on mobile YouTube or in popup Settings if the browser withholds the tab address.
- After approval, register the packaged image scripts at document start and filtering at document idle. If the current document can be identified, apply both without reloading the player. Never start a second copy of either component in that document.

- Search results pages: `/results`.
- Home and recommendation surfaces.
- Watch-page sidebar recommendations: `/watch`.
- End-screen recommendations in the video player.
- Watch URL cleanup for URLs containing Mix playlist parameters.

## Toolbar and settings

- The popup and options page use the same presets. An editable custom combination is saved locally when changing presets. The Custom button restores the last saved combination. Administrator rules take precedence and disable preset changes.
- Settings reflect the selected theme. An embedded illustration previews browsing image choices without contacting YouTube. Failed writes restore the saved choice and display an error.
- When one titled, playable destination is available, the popup offers **Open video** above the hidden list. Each link requires an unambiguous 11-character video ID. The destination contains only that ID and an optional validated start time from the corresponding watch URL.
- Live popup updates include the card labels, counters, issue state and link identities needed by the interface. A report copy waits for outstanding marks and capture, reloads the full report and checks the page session. A change to the badge setting refreshes open YouTube tabs.

## Blocking Settings

- Strict defaults enable all Mix card surfaces and Mix link cleanup. The options page can change each rule independently and enable ordinary playlist card hiding.
- **Clean links only** turns off all four card rules and leaves Mix link cleanup active. The popup shows **Links only** for that rule set.
- Turning off a card surface restores extension-hidden renderers in open YouTube tabs. Link changes apply to subsequent navigation.
- The popup’s main **Pause** control suspends blocking until the user resumes it. The adjacent menu offers a 15-minute pause. Open tabs restore hidden cards, and subsequent navigation keeps Mix links intact during the pause.
- **Hide playlist cards too** covers identified ordinary playlist recommendations on enabled Home, search and watch sidebar surfaces. The playlist option defaults to off.
- A prepared or administrator lock cancels any active pause. While the lock is active, the background rejects pause requests.
- Extension settings writes enforce the effective install and policy state. See [managed installation](docs/managed-installation.md) for how a prepared or policy-provided lock is applied.

## Browsing images and playback

- **Browsing images** defaults to **Show**. **Blur** softens and desaturates video thumbnails, inline previews, end-screen artwork, and Playables covers. **Hide** uses neutral backgrounds in those image slots. Card titles, links, and controls remain available.
- The image stylesheet loads before page content is displayed. The saved mode applies as soon as local storage responds and updates in open YouTube tabs.
- **Keep YouTube Autoplay off** uses the player’s native switch on standalone watch pages. Users who turn the extension option off can use YouTube’s switch to turn Autoplay back on. [YouTube Autoplay help](https://support.google.com/youtube/answer/6327615?hl=en)
- Browsing images and Autoplay are local preferences. The managed policy and pause govern the Mix blocking rules.

## Mix Detection

- A Mix recommendation link carries its own `list=RD...` query parameter on a YouTube watch or playlist destination.
- Numbered YouTube Music playlists with IDs starting in `RDCLAK5uy_` use normal playlist rules and keep their watch queue. A link that explicitly sets `start_radio=1` still requests radio playback.
- A renderer with an RD link is block-eligible when the URL is a visible primary,
  title, or thumbnail action, when the target is a known end-screen RD anchor,
  or when the renderer has an explicit Mix marker such as a radio renderer,
  `content-id-RD`, `data-is-mix`, `list-type=mix`, or an exact system Mix label or overlay.
- A single-video thumbnail, a standard video duration overlay, or another
  standalone title or thumbnail action for the same video establishes a standalone card when
  its renderer has no Mix or collection evidence. The card stays visible and
  its radio parameters can be cleaned during navigation. A matching plain link still counts when a thumbnail or preview transition hides it.
- A channel and two actions pointing to the same song and matching radio seed establish an individual search result before its duration appears. If one action disappears, keep that decision only for the same renderer, channel node, remaining action and video ID. Discard it on conflicting evidence. Explicit Mix and collection markers retain priority.
- YouTube's inline video preview and its loader are outside the recommendation surfaces.
- A lone hidden or secondary RD link must not remove an otherwise ordinary
  renderer. It is retained as a bounded unresolved diagnostic candidate with
  the reason, link role, visibility, target, and compact card evidence.
- Blocking targets known renderer-level cards and end-screen anchors. A link
  outside a known card is recorded as bounded diagnostic evidence.
- A semantic list item or article can be hidden when it carries its own explicit Mix marker and its playable links identify one Mix. Containers with competing playback destinations remain visible.
- The browser's navigation event triggers link cleanup even when YouTube changes the page URL without emitting a YouTube navigation event. Site events also trigger checks during renderer changes.
- Link cleanup requires a watch URL with a selected video. It removes the Mix playlist and its index while preserving the timestamp.
- Automatic scans select plausible playlist links. YouTube controls Home's card and shelf order.
- Keep hidden renderers attached so changes to the blocking rules can restore them.
- Every handled card produces an explicit decision/action record before the page is modified.
- A record includes the trigger link, target-resolution strategy, action, surface, Mix/video identifiers, visible card metadata, selected element identity and visibility data, and bounded DOM structure.
- Non-Mix playlist identifiers such as `PL...` must not be treated as Mixes.
- The extension reports blocked Mixes to the background script for local counters and per-page diagnostics.

## Diagnostic Contract

- The current diagnostic schema is version 2 and is documented in `docs/diagnostics.md`.
- A page session records exact extension build metadata, browser/page environment, ordered decision events, URL-cleaning events, scan health, potential missed candidates, retention counts, and user-added issue markers.
- Page events are sequenced in the content script before asynchronous messaging.
- Background writes are serialized so simultaneous scan, blocking, and popup actions cannot overwrite each other.
- Diagnostics are stored only in per-tab `chrome.storage.session` records, capped by count and a 180,000-byte per-tab budget, replaced on YouTube navigation, and deleted when the tab closes or counters are reset.
- Events and scan batches carry a page-session ID; the background rejects stale-page evidence and deduplicates bounded message retries.
- Live state is sent only to a popup Port subscribed to the same tab.
- The popup must show the current-page section only for a matching session on desktop or authorized mobile YouTube. Keep an explicit empty state when that page has no blocked cards. Hide stale page actions if the user revoked access.
- A user can mark one exact blocked event as a possible false positive or request a fresh, bounded capture of visible cards for a missed Mix.
- A missed-Mix capture must verify the page session before capture and persistence, use stable cross-capture fingerprints, retain only capture-local fingerprints, include shallow structure for retained generic visible-card context when known Mix signals are absent, and remain retryable after empty/unavailable results.
- Mutation-driven scans must coalesce overlapping renderer roots, cancel pending roots at a page-session boundary, avoid duplicate same-URL full scans, and report batching/drop counters without delaying relevant `href` or Mix-marker changes.
- If YouTube recycles a soft-blocked renderer into an ordinary non-Mix card, the extension must restore the element's prior hidden/display state; if it recycles the renderer into a different Mix, that new decision must be scanned and recorded.
- **Copy page log** is a voluntary clipboard export. It must never upload automatically and must retain a visible review-before-sharing notice.
- Reapplying blocking to the same Mix placement on the same renderer does not count it twice.
- **Email feedback** shows Gmail and Outlook web links and a selectable developer address. The links pass a generic subject and prompt. The user chooses whether to paste the reviewed page log.

## Home Grid Behavior

- Soft-collapse recognized Mix renderers so the blocking rules can restore them.
- Preserve YouTube's card and shelf order as thumbnails, previews, and continuation items load.
- Keep loading shells attached so YouTube can fill them with recommendations.

## Watch Sidebar Behavior

Chrome build output lives in `dist/`.

On watch pages, Mix sidebar renderers must be soft-collapsed instead of removed from the DOM:

- Set the renderer as hidden.
- Set `display: none !important`.
- Do not call `.remove()` for watch-sidebar recommendation renderers.
- Preserve enough extension-owned state to restore a soft-collapsed renderer if YouTube later reuses it for an ordinary non-Mix recommendation.

Key reason: YouTube's watch sidebar uses continuation items while loading more recommendations. Removing sidebar renderer nodes during continuation loading can leave YouTube's internal list state out of sync, causing an active `ytd-continuation-item-renderer[is-watch-page]` spinner to remain stuck between sidebar videos.

This was observed on:

`https://www.youtube.com/watch?v=vSyPzZ_wsgg`

## Localization Rules

- Chrome runtime locales live under `src/chrome/_locales/`.
- Chrome Web Store long descriptions live under `store-listing/chrome-web-store/listing/`.
- Chrome Web Store long descriptions do not include generated update-summary sections.
- Run `npm run sync:chrome-locales` after changing generated locale text or store listing footer shape.

## Uninstall Feedback

- Chrome may open `https://molodchyk.com/youtube-mix-blocker/uninstall/` after uninstall.
- The uninstall feedback URL may include only `source=chrome`, the extension version, and the Chrome UI language.
- Do not include user identifiers, local counters, settings, tab URLs, YouTube URLs, or YouTube page content in the uninstall feedback URL.
- The feedback form must remain optional and must be disclosed in `PRIVACY.md` and Chrome Web Store privacy notes.

## Release Rules

- Chrome release packages are built from `dist/`.
- Build with `npm run package`.
- Validate with `npm run check`.
- Keep app entries thin and feature-first module boundaries within the automated size and folder-density budgets.
- Keep source importable without hidden concatenation or source rewriting.
- Bump `package.json` when preparing a new Chrome Web Store release; the build, package filename, manifest, and release verifier consume that version as their single source of truth.
