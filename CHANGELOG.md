# Changelog

## Unreleased

Next Chrome release: 1.5.4.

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
