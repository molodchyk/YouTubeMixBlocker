# YouTube Mix Blocker

<p align="center">
  <img src="src/icons/icon-128.png" width="72" height="72" alt="YouTube Mix Blocker">
</p>

<p align="center"><strong>Hide YouTube Mix recommendations and open videos on their own.</strong></p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/youtube-mix-blocker/hcjmmaealhemocjdjfajldoneaidkaga"><strong>Chrome Web Store</strong></a>
  ·
  <a href="https://addons.mozilla.org/en-US/firefox/addon/youtube-mix-blocker/"><strong>Install for Firefox</strong></a>
  ·
  <a href="https://github.com/molodchyk/YouTubeMixBlocker/releases">Releases</a>
</p>

![A sample YouTube Home page before and after the extension hides the red Mix card. The five individual videos remain.](docs/media/home-before-after.webp)

## What it does

- **Hide automatic Mixes** on Home, in search, in watch sidebars, and on end screens. Home keeps YouTube's card and shelf order.
- **Open a video on its own.** Mix links keep the selected video and timestamp. Use **Clean links only** if you prefer to keep Mix cards visible.
- **Choose what you see.** Pick which areas to block, choose whether to hide ordinary playlist recommendations, and set browsing images to **Show**, **Blur**, or **Hide**. Image controls cover thumbnails, previews, and Playables artwork.
- **Review what happened.** The popup shows hidden cards on this page and all-time totals. Pause until you resume, or use the 15-minute option.

<details>
<summary>Preview the popup and browsing image controls</summary>

![The extension popup separates Mix cards hidden on the current page from all-time totals](store-listing/chrome-web-store/media/screenshots/en/02-popup-current-page-counters-1280x800.png)

![Browsing images in Show, Blur, and Hide modes](store-listing/chrome-web-store/media/screenshots/en/04-browsing-images-controls-1280x800.png)

</details>

## Choose your browser

Install the [Chrome Web Store edition](https://chromewebstore.google.com/detail/youtube-mix-blocker/hcjmmaealhemocjdjfajldoneaidkaga) in Chrome. The same store also serves [Edge](https://support.microsoft.com/en-us/edge/add-turn-off-or-remove-extensions-in-microsoft-edge), [Brave](https://brave.com/learn/using-chrome-extensions-in-brave/) and [Vivaldi](https://help.vivaldi.com/desktop/appearance-customization/extensions/) on desktop. Firefox has its own [Mozilla Add-ons edition](https://addons.mozilla.org/firefox/addon/youtube-mix-blocker/).

### Mobile YouTube

On **Vivaldi for Android**, use the same store listing so updates arrive through the store. [Vivaldi’s installation guide](https://help.vivaldi.com/android/android-tools/extensions-on-android/) explains how to turn on **Desktop site** for the store.

1. Choose **Add to Vivaldi** on the store page and confirm the installation.
2. Open [mobile YouTube](https://m.youtube.com/) in a browser tab. Open **Extensions** and select **YouTube Mix Blocker**.
3. Tap **Allow access** beside **m.youtube.com** and confirm the browser prompt. If the browser hides the page address, look under **Settings** in the popup for the same button. If an older tab shows **Reload tab**, use it when you are ready to restart that page.

On **Firefox for Android**, install the [Firefox edition](https://github.com/molodchyk/YouTubeMixBlockerFirefox#use-it-on-android). Both editions work in browser tabs. The native YouTube app runs separately.

If you use only desktop YouTube, no mobile permission is needed.

## Find a missing song

Open the toolbar popup on the search results page. If one hidden video can be identified, choose **Open video** beside its title. For several matches, expand **Hidden on this page** and pick the right one. A video opens in a new tab without starting the Mix. A recognized start time is preserved.

To browse the results with Mix cards visible, choose **Clean links only**. Switch back to **Strict** or **Custom** when you are done. The extension remembers your last custom rules on this device. Choose **Blocking settings** to adjust the areas or preview **Show**, **Blur** and **Hide** for thumbnails.

## Help and privacy

Open the extension on YouTube and select **Blocking settings** to adjust the rules. Administrators can use the [managed installation guide](docs/managed-installation.md) to freeze a chosen configuration on force-installed Chrome copies.

If a Mix slips through, use **A visible Mix was missed** in the popup. You can review a local diagnostic report and share it with a [GitHub issue](https://github.com/molodchyk/YouTubeMixBlocker/issues) or through **Email feedback**.

Blocking, settings, and counters are handled locally in your browser. The Chrome build can open an optional feedback page on uninstall. See the [privacy policy](PRIVACY.md) for permissions and details.

## Build from source

```sh
npm ci
npm run dev
```

Open `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked** → `dist-dev/`. Keep the watcher running to rebuild and reload when sources change.

Use `npm run build` for `dist/` or `npm run build:opera` for `dist-opera/`. Load the latter through `opera://extensions` in Developer mode for local Opera testing. `npm run check` runs the tests and verifies the release build and all 69 Chrome locale bundles in `src/chrome/_locales/`. See the [release checklist](docs/release-checklist.md) for packaging and store media, and the [Firefox repository](https://github.com/molodchyk/YouTubeMixBlockerFirefox) for that build.

## License

[GPL-3.0-only](LICENSE). If Mix Blocker saves you time, you can support development on [Buy Me a Coffee](https://buymeacoffee.com/molodchyk) or [Patreon](https://www.patreon.com/OMolodchyk).
