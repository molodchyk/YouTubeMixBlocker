# YouTube Elements Notes

This file records observed YouTube DOM shapes that matter for Mix blocking. YouTube changes markup often, so selectors should stay as narrow and behavior-based as possible.

## Mobile search

On 15 December 2026 a signed-out search showed a song in `ytm-video-with-context-renderer` and a Mix in `ytm-compact-radio-renderer`. Both used the same radio URL for the thumbnail, title and additional tap target. Keep the song visible even before the duration appears. An explicit radio renderer or `.radioBottomOverlayHost` on a card takes precedence. Recheck a hidden card when the last marker is removed.

Target only the individual card. Leave surrounding shelves, the player and items in the playback queue available. A playlist with an `RDCLAK5uy_` identifier and no explicit radio request keeps its queue.

## Mix URL Signal

Mix card links carry their own `list=RD...` parameters on YouTube watch or playlist destinations. The raw anchor must identify the list so a fragment link cannot inherit the surrounding page’s Mix.

Examples:

- `/watch?v=VIDEO_ID&list=RDVIDEO_ID&start_radio=1`
- `/watch?v=VIDEO_ID&list=RDCLAK5...&start_radio=1`

Ordinary playlist and course links can use other list prefixes. Under Strict defaults these cards stay visible:

- `/watch?v=VIDEO_ID&list=PL...`
- `/playlist?list=PL...`

### Numbered YouTube Music playlists

On 14 December 2026, the signed-out Spanish Music page showed seven shelves of numbered playlists. All 28 used `/playlist?list=RDCLAK5uy_...&playnext=1` and a collection thumbnail with a track count. One destination listed 97 available tracks. Opening a track used `/watch?v=VIDEO_ID&list=RDCLAK5uy_...` without `start_radio=1`. Removing the list parameter dropped the queue. These cards follow the optional playlist rule. Preserve the list and index during playback unless the action explicitly starts radio.

### Search results before the duration loads

On 14 December 2026, Spanish and English search results used `ytd-video-renderer` with a `ytd-channel-name` and two actions, `a#video-title` and `ytd-thumbnail a#thumbnail`. Both links pointed to `/watch?v=VIDEO_ID&list=RDVIDEO_ID&start_radio=1`. Some results loaded their `overlay-style="DEFAULT"` duration only after scrolling into view. Hiding a result earlier could keep it from loading this evidence.

Use the matching actions, channel and video renderer as an early single-video signal. Preserve the existing priority of explicit Mix markers and collection thumbnails. A title containing the word “Mix” has no bearing on this check.

An `RD...` URL remains the Mix URL signal, but its presence anywhere inside a
renderer is not sufficient by itself to hide that renderer. A visible
primary/title/thumbnail RD action, a direct RD suggestion anchor, or an
explicit renderer-level Mix marker is required. Single-video thumbnails and
standalone title or thumbnail actions for the same video can identify an ordinary video carrying a radio URL.
Unresolved links are recorded as bounded diagnostic candidates.

Legacy playlist renderers can carry either type of list. A semantic `article` or `role=listitem` can provide a safe fallback when it carries an explicit Mix marker and its playable actions identify one Mix without a separate video link.

## Home / Recommendations Grid

Observed empty slot after blocking:

```html
<ytd-rich-item-renderer>
  <div id="content" class="style-scope ytd-rich-item-renderer"></div>
</ytd-rich-item-renderer>
```

Observed XPath:

```text
/html/body/ytd-app/.../ytd-rich-grid-renderer/div[5]/ytd-rich-item-renderer[2]/div
```

Notes:

- When a Mix link sits inside both `yt-lockup-view-model` and `ytd-rich-item-renderer`, target the outer `ytd-rich-item-renderer` on the home grid. Removing only the inner lockup can leave a blank rich-grid slot.
- On the home grid, soft-collapse the outer `ytd-rich-item-renderer` with `display: none` instead of removing it. Hard removal can make YouTube refill/re-render the grid and repeatedly reintroduce the same Mix cards.
- Count each `videoId|listId` Mix key once per page view. YouTube can reintroduce the same recommendation during feed refill, and repeated hiding should not inflate counters.
- Empty `#content` divs can leave visible grid gaps if the parent slot remains.
- An empty direct `#content` can belong to a loading card that YouTube will fill in place. Keep the shell attached.
- YouTube's home `#contents` currently behaves as a wrapping flex container. Full-width nodes such as `ytd-rich-section-renderer` shelves can sit between small batches of `ytd-rich-item-renderer` cards. If a Mix is hidden before one of those full-width boundaries, later rich items cannot naturally wrap upward past the shelf.
- Preserve the DOM order and the computed flex order of cards and shelves. Earlier flex ordering moved ready cards while thumbnails and previews loaded.
- Leave hollow shells produced by other extensions attached so YouTube can manage the grid.
- YouTube may recycle an existing soft-hidden renderer by changing or replacing its links. Do not skip mutations merely because an ancestor has `data-mix-blocked`; restore the renderer when its selected Mix link becomes non-Mix, and treat a changed `RD...` identity as a new blocking decision.

Observed non-Mix course card:

```html
<ytd-rich-item-renderer>
  <div id="content">
    <yt-lockup-view-model>
      <a href="/watch?v=LIJ_G-LU_Qg&list=PLfIJKC1ud8ghW6bJq2lN-cAuElyF4hpvR">
      ...
      <div class="ytBadgeShapeText">4 Lektionen</div>
    </yt-lockup-view-model>
  </div>
</ytd-rich-item-renderer>
```

This is a course/playlist item, not a YouTube Mix, because the list prefix is `PL`, not `RD`.

Observed 2026 home Mix collection shape in a schema-v2 page log:

```html
<ytd-rich-item-renderer>
  <yt-lockup-view-model>
    <div class="ytLockupViewModelCollectionStack2 content-id-RD...">
      <a href="/watch?v=VIDEO_ID&list=RD...&start_radio=1">
        <yt-collection-thumbnail-view-model>
          <yt-collections-stack>Mix</yt-collections-stack>
        </yt-collection-thumbnail-view-model>
      </a>
    </div>
  </yt-lockup-view-model>
</ytd-rich-item-renderer>
```

Manual missed-Mix capture must include this collection/lockup family even when a future variant has not yet exposed an `RD...` anchor. A collection renderer alone is only context because ordinary `PL...` playlists and courses use related collection visuals. An `h3` or user playlist title containing “Mix” is not the same as an exact system Mix badge/stack label.

## Watch Page Sidebar

Observed newer sidebar Mix card container:

```html
<yt-lockup-view-model class="ytd-item-section-renderer lockup ytLockupViewModelWrapper">
  ...
  <a href="/watch?v=VIDEO_ID&list=RDVIDEO_ID&start_radio=1&rv=VIDEO_ID">
  ...
  <badge-shape>
    <div class="ytBadgeShapeText">Mix</div>
  </badge-shape>
</yt-lockup-view-model>
```

Notes:

- `yt-lockup-view-model` is a targeted removable container for sidebar Mix cards.
- On 3 December 2026, a live watch page delivered ordinary `yt-lockup-view-model`
  recommendations with `yt-thumbnail-view-model`, a duration badge, and an
  `RD...` URL on both the title and thumbnail. Baseline build
  `1.5.4+8300f0b06979` hid 19 such videos in an isolated Chromium profile.
  These cards are kept visible by
  the standalone-video check while confirmed collection Mixes remain eligible.
- When a card uses `yt-collection-thumbnail-view-model` or a collection stack,
  an RD action can still establish a Mix even if it contains nested thumbnail markup.

## Older Renderer Containers

Known targeted containers:

- `ytd-rich-item-renderer`
- `ytd-video-renderer`
- `ytd-compact-video-renderer`
- `ytd-grid-video-renderer`
- `yt-lockup-view-model`

These are the boundaries for blocking. A link in an unfamiliar renderer can
still be inspected in the page log. Search sections and feed wrappers stay in place.

## Diagnostic Evidence

Capture evidence before hiding or removing a renderer. The diagnostic snapshot is deliberately bounded but should preserve enough context to distinguish an actual Mix card from an ordinary video that contains a secondary `RD...` link:

- the exact trigger link and whether it is the card's primary or secondary link;
- the primary link, visible title, channel, badges, and every card link up to the documented cap;
- the resolved target tag/id/classes and the target-resolution strategy;
- visibility, viewport-relative position, and a short ancestor chain;
- a bounded structural snapshot with selected attributes; and
- the resulting action (`soft-collapse`, `remove`, or URL cleanup) and surface.

Record the total number of links/nodes inspected and explicit truncation flags whenever the snapshot omits data. Do not store raw HTML or an unbounded `outerHTML` dump.
