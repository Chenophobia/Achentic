# ACH-5 design

## Found
mission-control/public/index.html is one inline script. On load it reads
`S.app` from `location.hash`, then calls `renderAll()` synchronously, then
`refresh()` (async) fetches the project list into `S.apps`.
`renderTabs()` has always run this guard: `if (S.app && !S.apps.some(a =>
a.name === S.app)) S.app = '';`. On the very first `renderAll()`, `S.apps`
is still `[]`, so that guard fires immediately and wipes `S.app` before the
real list ever arrives — the exact bug ACH-2's done-check flagged as N/A.
Nothing else needs to change: `visible()`, `needs()`, `renderBooks()`,
`writeHash()` already key off `S.app` correctly once it survives.

Separately, on a phone (`max-width:820px`) `#books,#overview` are
`position:fixed;top:0;z-index:34`, covering `#top` (z-index 30) and
`#tabs` (z-index 29), which are `position:sticky` at that width. Their
close/Overview/All-tickets buttons are the top bar's buttons, so once
covered they can't be reached except by the (absent, on a phone) Escape key.

## Shapes considered
1. Gate the `S.app` clear on `S.loaded` (only clear once the real list has
   answered). Minimal, one line.
2. Delay the first `renderAll()` until after `refresh()`'s first answer.
   Rejected: changes load-time rendering for every page, not just the hash
   case, and the empty-state message already depends on an early render.

For the phone overlay: reposition `#books,#overview` to start below the
header (`top:calc(var(--top) + var(--tabsh))`, matching how `#banner`
already does it) instead of `top:0`, and drop below the header's z-index.
Rejected making `#top`/`#tabs` `z-index` higher still, since they already
win on position, not stacking, once the overlay no longer reaches up that
far.

## Chosen
(1) for the hash bug, and the repositioned overlay for the phone bug. Both
are one-line CSS/JS changes with no new state.

## Files touched
`mission-control/public/index.html` (two small edits), two new test files.

## Removed or simplified
Extracted the duplicated fake-DOM `vm` harness (`loadPage`/`fakeNode`/
`autoMock`) out of notice.test.mjs into test/support/dom.mjs, since this
ticket's test needs the same harness and a second copy would be pure
duplication.

## Risks
The mobile overlay fix assumes `--top`/`--tabsh` match the sticky header's
real rendered height; `#banner` already relies on the same assumption, so
this isn't a new risk, only a reused one.
