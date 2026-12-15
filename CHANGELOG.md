# Changelog

## Version 1.8.1

- Keeps blocking modes readable in the popup and settings. If the names need more space, the buttons can move to a new row.
- Clarifies the counters, video sidebar and light theme labels in Spanish for Spain and Latin America.

## Version 1.8.0

- Adds optional support for mobile YouTube. Open the extension on `m.youtube.com`, choose **Allow access** and confirm the browser prompt. The required desktop permissions stay the same.
- Keeps the song visible when YouTube gives a song and its Mix identical links. When a reused card loses its last Mix marker, it can reappear without waiting for another result to load.
- Preserves playback queues and video start times. **Open video** stays on the mobile site, and thumbnail controls leave the player alone.
- Checks the current page before displaying its counters and offers a reload for tabs opened before the extension had access.

## Version 1.7.0

- Keeps an ordinary song visible if its thumbnail or title link disappears briefly while the search result is loading. Numbered YouTube Music playlists keep their queue.
- Gives you a direct **Open video** shortcut when the hidden results point to one identifiable video. Keeps a valid start time and leaves out the Mix queue and tracking parameters.
- Lets you switch between **Strict**, **Clean links only** and your saved **Custom** rules from the popup. Locked settings stay locked.
- Adds a local preview for **Show**, **Blur** and **Hide**. Settings follow the popup theme and restore the saved choice if a write fails.
- Keeps keyboard focus in the hidden list during counter updates and refreshes badges across open YouTube tabs. The popup requests full diagnostic evidence when you copy a report and checks that the page still matches.

## Version 1.6.3

- Keeps individual songs visible in search while YouTube loads their duration badges, even when both the title and thumbnail start a radio session.
- Keeps numbered YouTube Music playlists visible by default and preserves their queue when you open a track. **Hide playlist cards too** still hides those recommendations.
- Keeps automatic Mix cards hidden and removes radio parameters when you choose an individual video.

## Version 1.6.2

- Keeps YouTube Home cards and shelves in YouTube's order while hiding Mix cards. Loading thumbnails and inline previews no longer trigger extension-driven rearrangement.
- Keeps regular video cards visible when YouTube briefly hides their plain video link.
- Gives covered browsing images a theme-matched background as new recommendations load.

## Version 1.6.1

- Completes translations for the popup, pause controls, blocking settings, playback, and feedback email across all 69 Chrome locales.
- Refreshes the localized popup screenshots and adds a screenshot of the Show, Blur, and Hide browsing-image options.

## Version 1.6.0

- Keeps standalone videos, current playback queues and unrelated destinations visible when a nearby link carries a Mix parameter. Recognizes genuine Mixes in more playlist and single-card layouts.
- Uses the browser’s own navigation event to clean Mix links during same-page navigation.
- Checks playlist link candidates and coalesces Home grid compaction into one layout pass per frame.
- Adds a one-click pause until resumed and a separate 15-minute option. Pausing restores hidden Mix cards in open tabs. A settings lock cancels the pause and prevents a new one.
- Adds an opt-in switch to hide ordinary playlist recommendation cards on selected surfaces.
- Adds Show, Blur, and Hide for browsing images, including video thumbnails, inline previews, and Playables artwork.
- Adds a Clean links only preset and an optional setting to keep YouTube Autoplay off for standalone videos.
- Adds Open video for hidden cards with an identifiable video. The link opens that video in a new tab without starting its Mix.
- Adds a Blocking settings page. Strict defaults hide Mix cards on all supported surfaces and clean Mix links. Each rule can also be set independently.
- Adds an optional settings lock for force-installed Chrome copies and a JSON policy export for managed deployments.
- Translates the new settings and popup controls in 24 existing non-English locales and adds Assamese, Odia and Burmese. Checks language tags and message placeholders across all 69 locales.
- Restores hidden Mix cards when their surface is disabled and prevents a pending Mix redirect from overriding a newer navigation.
- Keeps Home feed placeholders attached while recommendations load and reduces repeated layout checks when filling the early rows.
- Reworks the popup around current-page results, with a video-link cleanup indicator, compact lifetime counters, and collapsible settings.
- Makes missed-Mix capture easier to find and offers Gmail and Outlook web drafts alongside the local page log.
- Keeps standalone video recommendations visible when YouTube attaches a radio playlist to their links.
- Limits blocking to known recommendation cards and end-screen suggestions so a single link cannot remove its surrounding search section.
- Preserves YouTube's inline video preview and counts only the actual Mix recommendation.
- Requires an explicit Mix marker before passively reporting a card without an RD URL as a possible missed Mix. Ordinary playlists remain available in manual capture as context.

## Version 1.5.4

- Adds schema-v2, local-only page diagnostics with exact build/session context, pre-removal card evidence, decision/action records, URL-cleaning events, scan health, and communication health.
- Adds per-item possible-false-positive markers with protected target evidence, active bounded capture of up to 20 visible cards for missed-Mix reports, URL/session freshness checks, placement-stable duplicate fingerprints, truthful retry states, and voluntary bounded page-log clipboard export.
- Coalesces overlapping YouTube mutation roots into one diagnostic scan batch, cancels stale page-session work, avoids duplicate same-URL full scans, and reports batching efficiency/drop counters.
- Prevents a lone hidden or secondary `RD...` link from hiding an otherwise ordinary video card, while preserving visible primary Mix actions and explicit YouTube Mix markers; skipped links remain visible as bounded diagnostic candidates.
- Restores soft-hidden renderers when YouTube recycles them into ordinary cards and records a fresh decision when a renderer changes to a different Mix.
- Keeps the current-page popup panel visible at zero on YouTube and hides it on non-YouTube tabs.
- Adds page-session isolation, bounded retries, idempotent scan batches, serialized writes, per-tab session storage, count and byte retention limits, and tab-scoped live popup updates.
- Refactors runtime source into feature-first ES modules with thin app entries, public feature APIs, structural/import audits, and expanded automated tests.
- Aligns privacy and Chrome Web Store disclosures with locally processed diagnostic URLs and page content.

## Version 1.5.3

- Adds an optional Chrome post-uninstall feedback page for voluntary issue and feature feedback.
- Documents the feedback flow in the privacy policy and Chrome Web Store privacy notes.
- Keeps uninstall feedback URL parameters limited to source, version, and Chrome UI language.
- Expands Chrome runtime and Chrome Web Store localization coverage to the tracked 66 Chrome visible locales.
- Splits Firefox development into the separate `YouTubeMixBlockerFirefox` repository.
- Adds locale, manifest, and release verification scripts.
- Normalizes project license metadata to GPL-3.0-only.

## Version 1.5.2

- Removes empty spaces left in the YouTube home grid after Mix cards are blocked.
- Fixes a Chrome watch-sidebar issue where YouTube's loading spinner could remain stuck after scrolling sidebar recommendations.
- Changes Chrome watch-sidebar Mix blocking to soft-collapse Mix renderers instead of removing them, preserving YouTube's continuation loading state.

## Version 1.5.1

- Adds 50-language extension UI localization.
- Improves popup layout resilience for longer localized labels.

## Version 1.5

- Adds automatic cleanup of YouTube Mix watch URLs.
- Improves blocking of YouTube Mix cards in watch-page sidebar recommendations.
- Adds an optional popup with all-time counters and a disabled-by-default current-page badge counter.
- Adds English, German, and Ukrainian localization support.
- Reworks the extension internals for easier maintenance.

## Version 1.4

- Blocks YouTube Mixes on the recommended page.
- Blocks YouTube Mixes on YouTube search results pages.

## Version 1.0

- Blocks YouTube Mixes from the search "youtube.com/results" page.
