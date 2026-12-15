# Storage Ownership

This document assigns every browser-storage key to one feature and records its
shape, migration, retention, and quota policy.

## Persistent Local State

### `stats`

- Storage area: `chrome.storage.local`.
- Owner: `src/features/stats/`.
- Kind: local lifetime usage aggregates.
- Shape/version: implicit version 1:
  - `totalBlocked`: number;
  - `blockedBySurface`: object with `recommendations`, `search`,
    `watchSidebar`, and `endScreen` number fields; and
  - `urlsCleaned`: number.
- Migration: `normalizeStats` fills missing top-level and surface fields on
  every read. `initializeStoredState` writes the normalized shape at startup.
  Any future key rename or incompatible shape change requires an explicit
  migration and regression test.
- Retention: kept until the user presses **Reset counters** or removes the
  extension. Reset replaces the value with the default zeroed shape.
- Quota risk: negligible; the fixed aggregate is normally well below one
  kilobyte and contains no per-page history.

### `settings`

- Storage area: `chrome.storage.local`.
- Owner: `src/features/stats/` (popup preferences are persisted beside the
  counters by the same background runtime).
- Kind: user configuration.
- Shape/version: implicit version 1:
  - `showBadge`: boolean;
  - `showDetailedCounters`: boolean; and
  - `theme`: `system`, `light`, or `dark`.
- Migration: `normalizeSettings` fills missing settings from defaults on every
  read, and startup writes the normalized shape. Any future rename or
  incompatible value change requires an explicit migration and regression
  test.
- Retention: kept until the user changes a setting or removes the extension.
  Resetting counters does not reset these preferences.
- Quota risk: negligible; this is a fixed, small object.

### `blockingPreferences`

- Storage area is `chrome.storage.local`, owned by `src/features/blocking-settings/`.
- `rules` holds the independent blocking choices, including the opt-in playlist card rule. Missing or invalid values use Strict defaults.
- `customRules` remembers one editable combination of those choices. Switching between presets leaves it intact. The saved choice cannot override either type of administrator lock.
- `lockOnForceInstall` is the opt-in recorded in an ordinary install. For a prepared force-install, `frozenRules` holds the choices captured at activation and persists across worker restarts and updates.
- `pausedUntil` stores the local expiration time in epoch milliseconds for a timed pause, or `-1` for a pause until resumed. The background clears a pause on resume, expiration or lock activation.
- The background resolves and validates every write. Administrator values come from the read-only managed schema. The options page, popup, and YouTube content scripts read the effective configuration from the background.

### `browsingImagesMode` and `keepAutoplayOff`

- Storage area is `chrome.storage.local`. The options page writes each preference, and the matching YouTube content script reads it and listens for changes.
- `browsingImagesMode` accepts `normal`, `blur`, and `hide`. Missing or invalid values use `normal`.
- `keepAutoplayOff` accepts a boolean and defaults to `false`. When active, the extension uses YouTube’s own switch to keep Autoplay off on standalone watch pages.

## Per-Tab Session Diagnostics

### `tabDiagnostics:<tabId>`

- Storage area: `chrome.storage.session`.
- Owner: `src/features/diagnostics/`.
- Kind: temporary diagnostics and current-page runtime state.
- Shape/version: diagnostic schema version 2, normalized by
  `src/features/diagnostics/core/model.js`.
- Migration: legacy detail records and old `items` arrays are normalized on
  read. Schema changes must keep normalization and retention tests.
- Retention: one current YouTube page session per open tab. A new navigation
  replaces it; closing the tab, resetting counters, or ending the browser
  session removes it.
- Quota risk: capped at 180,000 serialized UTF-8 bytes per tab, with explicit
  compaction and omission counters. Total session usage still scales with the
  number of open YouTube tabs, so tab removal is part of the lifecycle.

### `tabBlockedCount:<tabId>`

- Storage area: `chrome.storage.session`.
- Owner: `src/features/diagnostics/`.
- Kind: derived compatibility/runtime count for the corresponding diagnostic
  record.
- Shape/version: one non-negative number derived from
  `tabDiagnostics:<tabId>.count`.
- Migration: no independent migration; the value is rewritten from normalized
  diagnostics and removed when the count becomes zero.
- Retention: follows the matching per-tab diagnostic record.
- Quota risk: negligible.

## Legacy Session Keys

`tabBlockedDetails` and `tabBlockedCounts` are legacy
`chrome.storage.session` maps owned by the diagnostics feature. They are read
only as migration input, never written by the current implementation, and are
removed by a full diagnostics reset. They must not be renamed or deleted from
the reader until the supported migration window is intentionally closed and
covered by tests.

See [diagnostics.md](diagnostics.md) for the schema-v2 evidence and retention
contract, and [../PRIVACY.md](../PRIVACY.md) for the user-facing disclosure.
