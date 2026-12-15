# YouTube Mix Blocker privacy in Microsoft Edge

This notice covers the edition built specifically for Microsoft Edge. A copy installed from a different store can have different permissions and removal behavior.

## YouTube pages

The extension uses page addresses, recommendation links and visible page elements on www.youtube.com to hide Mix recommendations, remove the automatic queue from links, adjust thumbnails and show counters. Opening a video still loads it from YouTube. When you open the toolbar popup, temporary access to the active tab lets the popup show page status. Reporting a missed Mix can record a limited sample of visible cards locally.

Mobile YouTube is optional. Choosing **Allow access** asks for m.youtube.com and permission to run the included scripts and styles on that site. These files can run on the current page and future visits. You can decline or revoke site access in Edge. Reload open mobile YouTube tabs after revoking access.

## What stays in your profile

The extension stores settings, your most recent custom combination of rules and lifetime counters locally. Administrators can supply managed rules. You can reset the counters, change settings and export the active rules and lock flag as a JSON file.

The session log for each YouTube tab can include the page address and title, route, language, viewport, build and browser information, scan counts, card links, visible titles, channel names, badges, attributes, positions and limited page structure. The log can also contain possible missed cards, samples you request and issue markers you add.

A tab log holds up to 40 recent events, 20 possible missed candidates and 180,000 serialized bytes. Older details can be omitted. A new YouTube navigation replaces the page session. Closing the tab removes its log. Resetting counters clears current logs, and Edge clears session storage when the browser session ends.

## What you can share

**Copy page log** puts the report on your clipboard. Review it for private information before sharing it. Email feedback links open Gmail or Outlook with a recipient, subject and generic prompt. The site receives those details when you open it. You decide what to paste and send. The extension never sends the log automatically.

The extension uses no tracking, advertising or analytics service. The developer does not receive or sell your browsing data. Removing the extension opens no feedback page. Copies you exported, placed on the clipboard or sent by email remain under your control or the receiving service’s policies.

## Questions

Keep private information out of public reports. For general questions, use the [project issue tracker](https://github.com/molodchyk/YouTubeMixBlocker/issues).
