# Privacy Policy

YouTube Mix Blocker processes a limited amount of YouTube page data locally to block Mix recommendations, clean Mix watch URLs, show counters, and provide user-visible diagnostics. It does not transmit, sell, or share that data.

The extension runs only on YouTube pages. It detects and removes YouTube Mix recommendations and cleans YouTube Mix watch URLs locally in the user's browser.

## Permissions

- `activeTab` - used only after the user opens the extension popup for the current YouTube tab, so the popup can show page-specific status and can request bounded visible-card evidence when the user explicitly reports a missed Mix.
- `storage` - used to save local extension settings and counters and temporary per-tab diagnostic evidence.
- `https://www.youtube.com/*` - used to recognize Mix recommendations and clean watch links on YouTube. When you change the badge setting, the extension updates its badge on open YouTube tabs.

### Optional mobile site access

Choosing **Allow access** beside `m.youtube.com` asks the browser for `https://m.youtube.com/*` and the `scripting` permission together. If the browser hides the current tab address, the same control appears in **Settings** in the popup. The extension uses these permissions to run the packaged scripts and thumbnail stylesheet on mobile YouTube, including the open page when possible. It registers those files locally for future visits. No code is downloaded from YouTube.

The mobile site uses the same local settings, counters and diagnostic limits as desktop YouTube. You can decline the request or revoke mobile site access in your browser’s extension settings. Reload any existing mobile YouTube tabs after revoking access. Desktop blocking does not require either optional permission.

## Stored Data

The extension remembers your most recent custom combination of blocking rules locally so that you can return to it after trying a preset. The image preview in settings is a built-in illustration.

Settings and lifetime counters are stored in `chrome.storage.local`. They remain on the user's device until the user resets them or removes the extension.

Browser administrators can provide blocking rules through `chrome.storage.managed`. **Export blocking policy** downloads the active blocking rules and a lock flag as a local JSON file.

For the current YouTube page in each open tab, the extension temporarily stores diagnostic evidence in `chrome.storage.session`. This can include:

- the YouTube page URL, title, route, language, and viewport;
- the extension build and browser environment;
- URLs, visible titles, channel names, badges, selected element attributes, visibility and position information, and a bounded structural snapshot for Mix cards the extension handled;
- scan totals and bounded evidence about possible visible Mix candidates the extension did not handle;
- when the user presses **A visible Mix was missed**, bounded snapshots of the currently visible YouTube cards needed to identify an otherwise unknown renderer; and
- issue markers the user adds in the popup, such as "This should not have been hidden" or the result of a missed-Mix capture.

Diagnostic storage is capped at 40 recent events, 20 possible unblocked candidates, and 180,000 serialized bytes per tab. The report records when older or detailed evidence was compacted or omitted. A new YouTube navigation replaces the previous page session, closing a tab removes its diagnostics, and Chrome clears `chrome.storage.session` when the browser session ends. Resetting counters also clears all current diagnostics.

## Network Behavior

YouTube Mix Blocker does not make network requests while it is installed and running. It does not use analytics, ads, tracking, remote code, external servers, or content scripts on non-YouTube sites.

## Voluntary Diagnostic Export

The popup's **Copy page log** button copies the current local diagnostic report to the clipboard only after the user clicks it. The extension does not upload the report. A copied report can contain YouTube URLs and visible page text, so the popup asks the user to review it before voluntarily sharing it with the developer or anyone else.

Under **Email feedback**, the Gmail and Outlook links open the selected webmail service with the developer's address, a generic subject, and a prompt. The user chooses what to paste and send.

## Optional Uninstall Feedback

After uninstalling the Chrome version, Chrome may open an optional feedback page at `https://molodchyk.com/youtube-mix-blocker/uninstall/`. The extension sets only generic URL parameters for `source=chrome`, the extension version, and the Chrome UI language. It does not send user identifiers, browsing data, settings, counters, YouTube page URLs, or YouTube content.

Submitting the feedback form is voluntary. The form is intended to be processed by Formspree and should not include personal data unless the user chooses to provide it.
