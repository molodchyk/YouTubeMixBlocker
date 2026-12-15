# Chrome Web Store Privacy Form

[privacy]
single_purpose:
YouTube Mix Blocker removes YouTube Mix recommendations from YouTube pages and cleans Mix watch URLs so videos open as regular video links. It does not replace the feed, add recommendations, change search, or modify unrelated websites.

permission.activeTab:
The activeTab permission is used only after the user opens the extension popup for the current YouTube tab. It lets the popup show page-specific counters and status and lets an explicit "A visible Mix was missed" action request bounded visible-card evidence from that active YouTube tab.

permission.storage:
The storage permission saves local extension settings and lifetime counters. It also stores bounded per-tab diagnostic evidence in Chrome session storage, including the current YouTube URL, visible card text and links, selected page structure, extension/browser environment, scan totals, and user-added issue markers. Each tab's diagnostics are capped at 180,000 serialized bytes. This data stays on the user's device, is not automatically transmitted, is replaced on navigation, and is removed when the tab or browser session ends.

permission.scripting:
The extension requests scripting together with access to https://m.youtube.com/* only when the user chooses Allow access next to that site in the popup. This registers the locally bundled Mix filtering scripts and thumbnail stylesheet for future visits and applies them to the current mobile YouTube tab without reloading playback when possible. No remote code is used.

host_permission:
The extension needs https://www.youtube.com/* to detect YouTube Mix cards and remove Mix playlist parameters from watch URLs. Users can grant optional access to https://m.youtube.com/* in the popup. If the browser hides the current tab address, this mobile permission is available in popup Settings. No other website is included.

optional_uninstall_feedback:
After uninstalling the Chrome version, Chrome may open an optional post-uninstall feedback page at https://molodchyk.com/youtube-mix-blocker/uninstall/. The extension includes only generic source, version, and Chrome UI language parameters. It does not include user identifiers, browsing data, extension settings, local counters, YouTube page URLs, or YouTube content. Feedback submission is voluntary and is intended to be processed by Formspree.

remote_code:
no

privacy_policy_url:
https://github.com/molodchyk/YouTubeMixBlocker/blob/main/PRIVACY.md

data_usage.personally_identifiable_information:
no

data_usage.health_information:
no

data_usage.financial_payment_information:
no

data_usage.authentication_information:
no

data_usage.personal_communications:
no

data_usage.location:
no

data_usage.web_history:
yes

data_usage.user_activity:
no

data_usage.website_content:
yes

data_usage.web_history_use:
The current YouTube page URL is processed and temporarily stored only to explain Mix blocking and URL-cleaning behavior in the user-visible page diagnostics. It is not transmitted.

data_usage.website_content_use:
Visible Mix-card titles, channels, badges, links, selected element attributes, and bounded page structure are processed and temporarily stored only to explain blocking decisions and possible missed Mixes in the user-visible page diagnostics. When the user explicitly reports a missed Mix, the extension also captures bounded evidence for currently visible YouTube cards so an unknown renderer can be identified. This data is not transmitted. The user may voluntarily copy a report to the clipboard and is warned to review it before sharing.

certification.no_sell_or_transfer:
yes

certification.no_unrelated_use:
yes

certification.no_creditworthiness:
yes

Policy note:
Chrome Web Store policy treats locally processed or stored page content as handled user data, even when it never leaves the device. See https://developer.chrome.com/docs/webstore/program-policies/user-data-faq
