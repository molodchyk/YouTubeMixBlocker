# Uninstall Feedback Snapshot — 2026-07-26

This snapshot records the 17 inbox submissions visible in the Formspree
`YouTube Mix Blocker Uninstall Feedback` form on 2026-07-26.

Privacy handling:

- Free-text feedback is preserved as submitted.
- Formspree submission identifiers, status metadata, and reply addresses are
  intentionally omitted.
- All submissions reported `source=chrome` and `version=1.5.3`.
- Times below are the times displayed by Formspree; no timezone is asserted.

## Summary

| Reason | Count |
|---|---:|
| `blocked_incorrectly` | 7 |
| `other` | 5 |
| `not_enough_blocking` | 3 |
| `configuration` | 1 |
| `no_longer_needed` | 1 |

The most urgent signal is false-positive blocking of ordinary music content.
Four written reports independently say that regular songs, music videos, or
anything containing music were blocked. One Spanish report describes both
failure modes at once: Mixes were not blocked while search results were
removed.

The submissions contain limited diagnostics: 11 of 17 have no meaningful
details, and only one meaningful requested-feature response was supplied
(`if it worked correctly`). Future feedback forms should consider asking for
the affected YouTube surface and whether the removed item was a normal video,
playlist, or Mix card, without collecting the page URL automatically.

## Engineering Interpretation

The current evidence does not yet distinguish among three plausible causes:

1. The extension correctly removed Mix cards, but some users expected the
   initial song/video card to remain and only the radio/Mix continuation to be
   stripped after opening it.
2. A regular video renderer contained a secondary or hidden `RD...` link, and
   the extension removed the whole renderer even though the visible primary
   link was an ordinary video.
3. A browser, locale, account experiment, or newer YouTube renderer produced a
   DOM shape not represented by current manual testing.

Schema-v2 local page diagnostics were added in response. They record whether
the triggering `RD...` link was selected-primary, title, thumbnail, or
selected-secondary; its visibility and compact DOM path; the resolved target
and action; bounded pre-removal card structure; scan health; and explicit user
markers for an incorrect block or a visible missed Mix. See
`docs/diagnostics.md`.

The 1.5.4 implementation also applies a conservative renderer guard: a lone
hidden or secondary `RD...` link without an explicit YouTube Mix marker is
kept visible and recorded as a bounded diagnostic candidate. Visible
primary/title/thumbnail RD actions and explicit Mix renderers remain blocked,
preserving the extension's strict behavior while removing the concrete
secondary-link false-positive path.

The alternative behavior "leave the initial card visible but strip the Mix
after click" remains a product hypothesis, not the default implementation. It
would weaken the extension's original strict philosophy—block the Mix without
an in-extension bypass—and should be evaluated only after page logs show
whether reports are expectation mismatch or actual false positives.

## Submissions

| Formspree time | Language | Reason | Details | Requested feature |
|---|---|---|---|---|
| 2026-07-26 01:50 | `en-US` | `other` | it blocks all songs because they lead to mixes. I still want songs just no mixes | — |
| 2026-07-25 23:56 | `en-US` | `blocked_incorrectly` | all music was blocked with very few exceptions | if it worked correctly |
| 2026-07-25 13:21 | `en-US` | `blocked_incorrectly` | It blocked all music videos and anything that contained music. | — |
| 2026-07-25 07:39 | `th` | `blocked_incorrectly` | — | — |
| 2026-07-23 17:11 | `es-ES` | `not_enough_blocking` | no bloqueo mixes y ademas eliminaba resultados de busqueda | — |
| 2026-07-23 03:45 | `en-US` | `blocked_incorrectly` | it blocked regular music videos | — |
| 2026-07-21 13:25 | `vi` | `other` | — | — |
| 2026-07-21 12:37 | `en-US` | `other` | — | — |
| 2026-07-19 22:16 | `zh-TW` | `other` | — | — |
| 2026-07-19 20:50 | `en-US` | `configuration` | — | — |
| 2026-07-18 15:38 | `en-US` | `not_enough_blocking` | — | — |
| 2026-07-18 05:04 | `en-US` | `not_enough_blocking` | — | — |
| 2026-07-17 00:20 | `ja` | `no_longer_needed` | — | — |
| 2026-07-16 15:17 | `en-GB` | `other` | — | — |
| 2026-07-16 09:11 | `en-US` | `blocked_incorrectly` | — | — |
| 2026-07-12 10:14 | `en-US` | `blocked_incorrectly` | k | k |
| 2026-07-08 01:45 | `ja` | `blocked_incorrectly` | — | — |
