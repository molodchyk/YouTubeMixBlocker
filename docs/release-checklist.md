# Release Checklist

## Automated Checks

Run these commands with Node.js and PowerShell 7 (`pwsh`) available on the command line.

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
- `npm run package` checks the manifest, verifies the archive against the build, then moves prior Chrome packages to `release/archive/`. The previous bytes remain available. Unrelated ZIP files stay where they are.
- `npm run verify:release` permits no release zip, but when the current-version zip exists it requires its paths and every file byte to match `dist/`. Run `npm run package` again after the final source/build change, then rerun the verifier.

## Localized blocking modes

- Save a custom rule so all three mode buttons are visible. Check the popup and settings at 320 and 360 CSS pixels, then at the normal desktop width.
- In Spanish for Spain and Latin America, check that **Estricto** and **Personalizado** stay whole. **Solo limpiar enlaces** can wrap at spaces. A button can move to a new row when needed.
- Switch modes with the keyboard. Check that focus stays visible, the selected button is clear and the layout stays stable. Repeat in a right-to-left language and with touch controls.
- Inspect the words as well as the box sizes. A split word can fit inside a button without triggering a horizontal overflow check.

## Manual Chrome Checks

- Compare the previous and candidate required permissions and static content matches. Verify the same extension ID stays enabled after updating and that saved settings and counters remain.
- In a mobile-capable browser, check the page without a grant, the user-initiated prompt, cancellation, approval, a second visit and removal of access. The only optional permissions are `scripting` and `https://m.youtube.com/*`.
- Use a mobile song and Mix with equal watch URLs. Verify that only the Mix is hidden, the song opens without the Mix queue, an editorial playlist keeps its queue and thumbnail choices leave the player alone.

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
