# Page Diagnostics

YouTube Mix Blocker keeps a bounded, local explanation of what it saw and did on the current YouTube page. The goal is to make a copied page log sufficient to reproduce or fixture a false positive, a missed Mix, a target-selection problem, or a URL-cleaning problem without collecting an unbounded page dump.

## Ownership and Schema

- Current `schemaVersion`: `2`.
- Pure state policy: `src/features/diagnostics/core/model.js`.
- Content session/delivery capture: `src/features/diagnostics/content/`.
- Blocking evidence capture: `src/features/mix-blocking/content/evidence.js`.
- Background persistence: `src/features/diagnostics/background/`.
- Popup presentation/export: `src/features/diagnostics/popup/`.
- Per-tab storage keys: `tabDiagnostics:<tabId>` and `tabBlockedCount:<tabId>` in `chrome.storage.session`.
- Legacy `tabBlockedDetails` and `tabBlockedCounts` maps are read during migration and removed by a full diagnostics reset.

The complete cross-feature storage-key inventory is maintained in
[`storage-ownership.md`](storage-ownership.md).

Every page session records:

- a random page-session ID, start time, navigation sequence, and navigation reason;
- exact extension `version`, `versionName` build identifier, and distribution classification;
- browser user agent/platform/brand data;
- page URL, title, route/path, document/UI language, ready state, viewport, and device-pixel ratio;
- ordered diagnostic events;
- aggregate scan health and possible unblocked candidates;
- message-delivery attempts, failures, last success, and last error;
- user-added issue markers; and
- retention limits, total observed entries, and dropped-entry counts.

## Blocking Decision Events

A `card-blocked` event is created before the DOM is modified. It contains:

- an event ID, page-session ID, sequence, and timestamp;
- detected surface, Mix list/video IDs, and the exact trigger URL;
- signals that caused the decision;
- the chosen renderer target and the strategy used to resolve it;
- the resulting action, such as soft collapse or removal;
- visible title/channel/badges/text;
- primary-link and trigger-link roles plus bounded link metadata;
- selected identity, visibility, position, ancestor, and structural information; and
- explicit link/structure truncation information.

The content script deduplicates the same Mix list/video key per page so YouTube renderer refills do not inflate lifetime counters. The diagnostic model separately records placements and unique list IDs.

## URL-Cleaning Events

A `url-cleaned` event records the trigger, original URL, cleaned URL, list/video IDs, `start_radio` state, action, sequence, and page context. During the navigation caused by cleanup, the background retains a matching event for up to ten seconds so it appears in the destination page log.

## Scan Health and Missed Candidates

Aggregated scan health records scan passes, links inspected, `RD...` links observed, cards blocked, already-blocked targets, unresolved targets, possible unblocked candidates, recycled renderers restored, and the most recent scan time. Mutation-driven work also records batches, mutations observed, roots queued, roots coalesced, roots skipped, roots disconnected before flush, roots that became irrelevant before flush, and roots actually scanned.

`standaloneRdLinks` counts link observations on kept standalone video cards. Manual capture includes the matching thumbnail or title evidence for these cards when they are in view.

Potential missed-candidate evidence is deliberately bounded. Passive scans record cards with an explicit Mix marker and no `RD...` link, and record unresolved `RD...` links with the exact eligibility reason, link role and visibility, resolved target, trigger URL and path, and a compact card snapshot. Generic playlist collections can appear as context in a manual viewport capture. Passive scans construct at most 20 candidates per pass and report additional matches through `candidateRecordsDropped`. Repeated observations are deduplicated by fingerprint and retain first/last-seen times and a seen count.

The popup supports two voluntary annotations:

- **This should not have been hidden** targets one exact blocking event.
- **A visible Mix was missed** performs a fresh, non-mutating capture of the current viewport and attaches only that capture's retained candidate fingerprints.

The missed-Mix capture enumerates current renderer families plus collection/lockup structures, deduplicates nested cards, ranks explicit `RD...`, system Mix-label, radio, and collection signals, and keeps bounded visible-card context even when no known Mix signal is present. Ordinary `PL...` playlists, including user playlists whose title contains “Mix,” remain context unless an authoritative YouTube Mix signal is present. Candidate fingerprints combine stable content identity with a bounded DOM-placement signature, so simultaneous duplicate placements remain distinct while the same unchanged placement stays stable across retries. They do not contain the request ID or capture order.

It captures at most 20 candidates. The four strongest candidates keep the deeper bounded structure, while every remaining retained candidate keeps a shallow structural sample instead of losing its DOM shape entirely. Each likely candidate also records the exact bounded signal elements that produced its score. The direct content response uses at most 160,000 UTF-8 bytes and the stored result remains under the 180,000-byte per-tab budget.

Capture status is explicit:

- `captured` means likely Mix evidence or visible card context was retained;
- `empty` means no visible card was available, so the popup remains retryable;
- `unavailable` or `invalid-response` records why the page could not be inspected; and
- `stale` is rejected when the page session changes and is not attached to the new page.

The content request has a three-second timeout. Page/session preflight and final persistence run inside the serialized storage queue, while the cross-context page inspection runs outside that queue so it cannot block unrelated tabs. The expected canonical YouTube URL is checked against stored context, the live tab, and the content page before and after capture. A final queue-consistent session/URL check downgrades the result to `stale` if navigation replaced or drifted from the page before the popup response is returned.

The popup waits for an in-progress capture before copying and refreshes state first, so an immediate **Copy page log** click cannot export the pre-capture state. Live counter updates cannot re-enable the report button while capture is pending. These annotations change only the local diagnostic report; they do not change blocking behavior or transmit anything.

After a capture succeeds, or when **Hidden on this page** is open, the popup shows **Copy page log** and **Email feedback** together. Expanding **Email feedback** shows browser links for Gmail and Outlook and a selectable developer address. The email draft prompts users to describe what happened and optionally paste a reviewed log.

## Retention and Lifecycle

- Recent diagnostic events retained per tab: 40.
- Possible unblocked candidates retained per tab: 20.
- User issue markers retained per tab: 20.
- Maximum serialized diagnostic state per tab: 180,000 UTF-8 bytes.
- Per-tab byte retention first compacts bounded card structure/link/text evidence, preserves false-positive target events plus manually captured and higher-confidence candidates ahead of unreferenced/passive context, then omits lower-priority evidence if necessary.
- Arrays, strings, object depth, object keys, link lists, and DOM snapshots have independent caps in the capture/sanitization layers.
- `retention.totalEvents` and `retention.droppedEvents` expose event truncation.
- `retention.totalUniqueCandidates` and `retention.droppedCandidates` expose candidate truncation.
- `scanHealth.candidateRecordsDropped` exposes candidate records omitted before messaging, while `candidateEvidenceCompacted` reports candidates sent without their full snapshot to stay within the message budget.
- `scanHealth.manualCaptures`, manual candidate totals, capture failures, and mutation-root batching counters expose whether explicit capture and scan coalescing worked.
- `retention.approximateBytes`, `compactedForByteBudget`, and `droppedForByteBudget` expose storage-size enforcement.
- A YouTube SPA navigation initializes a new page session and replaces the prior page evidence.
- Closing a tab deletes that tab's entry.
- Resetting counters deletes all current page diagnostics.
- `chrome.storage.session` survives a Manifest V3 service-worker restart but is cleared when the browser session ends.
- Old `items` arrays and `tabBlockedCounts` values are normalized into schema v2 when read.

Writes are serialized globally at the storage boundary and ordered per tab at the message router. This prevents scan, block, URL-cleaning, and popup issue messages from overwriting one another.

Each content message has an idempotency ID and a bounded retry. The background rejects events whose page-session ID does not match the active tab session and suppresses retried message IDs. Scan batches are cleared when a new page session starts, so mutation roots and health from the prior URL cannot leak into the new page log. Same-URL YouTube navigation notifications do not trigger duplicate full-document scans. YouTube navigation events and a DOM/URL fallback cover SPA transitions that are not visible through isolated-world history hooks.

Per-tab records are stored under separate keys so activity in one tab does not rewrite every other tab's diagnostic payload. Full diagnostic state is pushed live only through a tab-scoped popup Port and only while a popup is actually subscribed.

## Privacy and Export

Diagnostics remain on the user's device and are never uploaded by the extension. The popup's **Copy page log** action writes JSON to the clipboard only after a user click. The JSON can contain YouTube URLs, visible titles/channel names, and bounded page structure, so both the popup and exported `privacyNotice` instruct the user to review it before sharing. Page-controlled active-tab titles and URLs are independently length-bounded before export.

See `PRIVACY.md` and `docs/chrome-web-store-privacy-form.md` for the matching public disclosures.

## Fixture Workflow

When a report reveals a new renderer or failure:

1. Identify the relevant event/candidate and its build, page route, trigger link, target strategy, action, and issue marker.
2. Reduce the bounded `card.structure` evidence to the smallest representative static DOM fixture.
3. Remove unrelated titles, URLs, channel names, and identifiers from the committed fixture.
4. Add a regression test around pure URL/decision policy or a DOM integration test around the captured renderer shape.
5. Record the confirmed selector/behavior in `YOUTUBE_ELEMENTS.md`.
