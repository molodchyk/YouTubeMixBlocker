# Managed installation

## Prepare a lock in the current profile

1. Open **Blocking settings** from the extension popup.
2. Choose where to hide Mix cards, whether to hide ordinary playlist cards and whether to clean Mix links. **Strict** restores the default Mix rules.
3. Turn on **Lock blocking settings when force-installed**. You can adjust the rules during preparation.
4. Have the administrator force-install the same extension ID in that profile. The extension saves the latest rules on its first read in that install state. Check for **Locked** in the popup and refresh any YouTube tabs that were open when Chrome changed the installation.

The extension checks for an administrative install with `mayDisable: false` through `chrome.management.getSelf()`. This check uses the extension's own install information and requires no additional manifest permission. [Chrome management API](https://developer.chrome.com/docs/extensions/reference/api/management)

## Deploy an exact set of rules

Choose **Export blocking policy** to download the active rules. An administrator configures the extension for force-install and supplies these application policy values to the same extension ID. A new profile receives the rules from `chrome.storage.managed`. Use the platform-specific instructions to import the values. [Chrome force-install setup](https://support.google.com/chrome/a/answer/6306504) · [Configuring extension policy on each platform](https://www.chromium.org/administrators/configuring-policy-for-extensions/)

```json
{
  "lockBlockingSettings": true,
  "blockingRules": {
    "recommendations": true,
    "search": false,
    "watchSidebar": true,
    "endScreen": true,
    "cleanMixLinks": true,
    "hidePlaylistCards": false
  }
}
```

In the Google Admin console's extension configuration file, wrap each of the two exported policy values in a `{"Value": ...}` object. On Linux, place the policy object under `3rdparty.extensions.<extension ID>`. On Windows, use the extension's `3rdparty\extensions\<extension ID>\policy` key under Chrome policy. Verify that both policies appear for the installed extension in `chrome://policy`. [Chromium platform policy instructions](https://www.chromium.org/administrators/configuring-policy-for-extensions/)

A managed `true` lock takes precedence over prepared local rules. Omitted policy rules take their Strict value. An explicit `false` lets users edit the rules while force-install remains active. With no administrator lock value, the prepared local lock applies if the user enabled it. The administrator controls the policy and can change it later. [Chrome managed storage](https://developer.chrome.com/docs/extensions/reference/manifest/storage)

An active settings lock ends any running pause and disables the popup pause control.
