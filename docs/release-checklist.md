# Release Checklist

## Automated Checks

Run these commands before preparing a Chrome Web Store package:

```powershell
npm run sync:chrome-locales
npm test
npm run audit:structure
npm run verify:imports
npm run package
npm run check
npm run verify:store-screenshot-layout
```

`npm run package` must precede the final `npm run check` whenever a release ZIP already exists, because the release verifier intentionally rejects a ZIP that does not byte-match the current deterministic build.

## Chrome Package

- Build from `dist/`.
- Confirm `dist/_locales/` matches the locale list in `scripts/chrome-locales.mjs`.
- Confirm the Chrome Web Store detailed-description files live under `store-listing/chrome-web-store/listing/` and include the GPL-3.0 source footer.
- Confirm the optional uninstall feedback page at `https://molodchyk.com/youtube-mix-blocker/uninstall/` is deployed and posts to the intended Formspree endpoint before publishing a build that opens it.
- Upload `release/youtube-mix-blocker-chrome-<version>.zip` after rebuilding it with `npm run package`. Confirm that the manifest version is higher than the last published version.
- `npm run package` removes older `release/youtube-mix-blocker-chrome-*.zip` files before writing the latest CWS upload zip.
- `npm run verify:release` permits no release zip, but when the current-version zip exists it requires its paths and every file byte to match `dist/`. Run `npm run package` again after the final source/build change, then rerun the verifier.

## Manual Chrome Checks

- Load `dist/` unpacked in Chrome and confirm the popup opens, counters render, and Mix blocking still runs on YouTube.
- On YouTube with zero handled cards, confirm the current-page empty state and diagnostic controls remain visible.
- Confirm the current-page section is absent on non-YouTube tabs.
- Confirm a handled Mix creates a pre-removal event with title/link/target/action evidence and that its exact "should not have been hidden" marker appears in a copied page log.
- Put a visible card in view, press "A visible Mix was missed", then immediately copy the page log; confirm copy waits and the capture is session-matched.
- Confirm a successful missed-Mix capture contains capture-local fingerprints and visible card evidence.
- Confirm an empty missed-Mix capture remains retryable and explains how to retry.
- Confirm URL cleanup produces an ordered event containing original and cleaned URLs.
- Confirm the copied page log shows schema/build/session/environment/scan-health/retention fields and a review-before-sharing notice.
- Close the YouTube tab and confirm its session diagnostics are removed.
- Confirm localized Chrome name, description, and popup strings with at least one Latin, one CJK, and one RTL locale.
- For `ar`, `fa`, `he`, and `ur`, confirm the popup and settings use the matching `lang` value and `dir="rtl"`.
- Check the timed pause for a localized time and confirm that the settings, pause and image controls remain readable in narrow windows and with long labels.
