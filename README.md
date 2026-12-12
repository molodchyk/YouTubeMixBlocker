# YouTube Mix Blocker

<p align="center">
  <a href="https://chromewebstore.google.com/detail/youtube-mix-blocker/hcjmmaealhemocjdjfajldoneaidkaga">
    <img src="src/icons/icon-128.png" alt="YouTube Mix Blocker icon" width="96" height="96">
  </a>
</p>

A small Chrome extension that removes YouTube Mix recommendations from YouTube pages and cleans Mix watch URLs so videos open as regular video links.

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/hcjmmaealhemocjdjfajldoneaidkaga.svg?label=Chrome%20Web%20Store&color=blue)](https://chromewebstore.google.com/detail/youtube-mix-blocker/hcjmmaealhemocjdjfajldoneaidkaga)
[![License: GPL-3.0-only](https://img.shields.io/badge/License-GPL--3.0--only-blue.svg)](LICENSE)

## Features

- Blocks YouTube Mix cards in recommendations.
- Blocks YouTube Mix cards in search results.
- Blocks YouTube Mix cards in watch-page sidebar and end-screen suggestions.
- Removes empty home-grid spaces left behind after Mix cards are blocked.
- Cleans Mix watch URLs by removing Mix playlist parameters.
- Offers individual blocking controls and an optional [force-install settings lock](docs/managed-installation.md) in **Blocking settings** from version 1.6.0.
- Lets users pause blocking until they resume it, with a 15-minute option in the popup.
- Offers an opt-in setting to hide ordinary playlist recommendation cards in selected areas.
- Opens an individual video without its Mix from **Hidden on this page** when the card identifies a video.
- Offers **Clean links only** to keep Mix cards visible and open selected videos as standalone links.
- Offers **Browsing images** settings to blur or hide thumbnails, browsing previews and Playables artwork.
- Can keep YouTube’s own Autoplay switch off on standalone watch pages.
- Includes an optional popup with counters for blocked Mixes and cleaned URLs.
- Includes bounded, local-only page diagnostics with explicit visible-card capture for missed Mixes; reports can be copied voluntarily when troubleshooting.
- Keeps the badge counter disabled by default.
- Ships localized popup and settings text in all 69 Chrome locale bundles.

## Install

Install the published extension from the [Chrome Web Store](https://chromewebstore.google.com/detail/youtube-mix-blocker/hcjmmaealhemocjdjfajldoneaidkaga).

## From Source

1. Install dependencies:

   ```powershell
   npm install
   ```

2. Start the development watcher:

   ```powershell
   npm run dev
   ```

3. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select `dist-dev/` once. Chrome labels it **YouTube Mix Blocker (Dev)**.

Keep the watcher running while testing. A successful build reloads the extension and refreshes the active tab when it is on YouTube. Start `npm run dev` again after stopping the watcher or restarting the computer.

## Development

Source files live in `src/`. Live development builds go into `dist-dev/`. `npm run build` generates `dist/` for release verification and packaging.

`npm run build:opera` generates `dist-opera/` for Opera Add-ons. Pass a revision with `npm run build:opera -- 1` to append `.1` to the shared version. Open `opera://extensions` in Developer mode to load `dist-opera/`. The managed installation controls and automatic uninstall survey are features of the Chrome build.

Useful commands:

```powershell
npm run dev
npm run build
npm test
npm run audit:structure
npm run verify:imports
npm run sync:chrome-locales
npm run verify:locales
npm run verify:manifest
npm run verify:release
npm run package
npm run check
```

`npm run check` runs unit tests, architecture and import-graph audits, builds the Chrome extension, runs release verification, and syntax-checks generated JavaScript files.
`npm run verify:locales` checks each tracked locale bundle for matching message keys, a valid language tag and valid substitutions. It also checks for a matching Chrome Web Store listing file.
`npm run verify:manifest` checks generated manifest paths.
`npm run verify:release` runs release-facing metadata, privacy, and package-shape checks.

## Project Structure

- `src/` - extension source files.
- `src/app/` - thin content-script, background, and popup composition roots.
- `src/features/` - feature-owned core, content, background, and popup modules.
- `src/platform/` - Chrome and DOM boundary adapters.
- `src/shared/` - small cross-feature infrastructure with no feature policy.
- `src/chrome/_locales/` - Chrome runtime localization messages.
- `docs/` - diagnostics, Chrome Web Store automation fields, privacy form answers, and release checks.
- `docs/storage-ownership.md` - browser-storage keys, owners, schemas, migrations, retention, and quota policy.
- `dist/` - generated Chrome build.
- `dist-dev/` - stable unpacked folder for live testing.
- `EXTENSION_SPEC.md` - Chrome behavior notes and release rules.
- `store-listing/chrome-web-store/` - Chrome Web Store listing text, screenshots, promo images, and review notes.
- `release/` - locally generated upload packages.

## Related Project

The Firefox version now lives in its own repository:

```text
https://github.com/molodchyk/YouTubeMixBlockerFirefox
```

## Privacy

YouTube Mix Blocker processes YouTube page data locally to provide blocking, URL cleanup, counters, and bounded page diagnostics. Settings and counters are stored locally; temporary per-tab diagnostic evidence is stored in browser session storage. None of this data is automatically transmitted, sold, or shared.

The extension uses `activeTab`, `storage`, and the `https://www.youtube.com/*` host permission. It does not make network requests while installed and does not use analytics, ads, tracking, content scripts on non-YouTube sites, or remote code.

The popup can copy a diagnostic page log only when the user explicitly clicks **Copy page log**. The user should review that report before voluntarily sharing it because it can contain YouTube URLs and visible card text.

After uninstalling the Chrome version, Chrome may open an optional feedback page at `https://molodchyk.com/youtube-mix-blocker/uninstall/`. The extension passes only generic `source`, `version`, and UI-language parameters to that page.

See [PRIVACY.md](PRIVACY.md) for the full privacy policy.

## Release Notes

See [CHANGELOG.md](CHANGELOG.md).

## Feedback

Feedback is welcome. You can leave a review on the [Chrome Web Store](https://chromewebstore.google.com/detail/youtube-mix-blocker/hcjmmaealhemocjdjfajldoneaidkaga), open an issue on GitHub, or write to [molodchykr@gmail.com](mailto:molodchykr@gmail.com).

On YouTube, use **A visible Mix was missed** or open **Hidden on this page** to report a blocking issue. **Email feedback** shows Gmail and Outlook web links and the developer's email address. Choose a service to open a draft and add a reviewed page log if useful.

## Support

If this extension saves you time and you want to support its development:

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-FFDD00?logo=buymeacoffee&logoColor=000)](https://buymeacoffee.com/molodchyk)
[![Patreon](https://img.shields.io/badge/Patreon-support-F96854?logo=patreon&logoColor=fff)](https://www.patreon.com/OMolodchyk)

## License

Licensed under GPL-3.0-only. See [LICENSE](LICENSE).
