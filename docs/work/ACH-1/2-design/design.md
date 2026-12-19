# ACH-1 design

## Found
`mission-control/public/index.html` is one file: inline CSS, markup, JS. `#frame` holds `#rail` (left column: Needs-you header `#nyh`, list `#nyl` of `.ny` cards, `+New ticket` `#newt`) then `#stage` then `#detail`. Wall mode is `S.wall` + `body.wall`, hides `#rail`/`#status`/`#drawer`/`#legendp`, shows `#wallneeds` pill, toggled by `#bwall`. `#legendp` already shows the pattern for a fixed dropdown anchored off a top-bar button, which the Needs-you panel can copy. `renderRail()` already builds `.ny` cards keyed by ticket/bug id and `sync()` preserves DOM nodes (so scroll position and open "More" survive a re-render) — moving the same list into a panel keeps that for free.

## Shapes considered
1. Keep `#rail` but collapse it under `#top` via CSS only. Rejected: still reserves layout space, and the Wall button/mode would need its own removal regardless.
2. New `#nypanel`, fixed-positioned under a new `#bneeds` button, fed by the existing `renderRail()`/`.ny` markup; drop `#rail`, `#wallneeds`, `S.wall`, `setWall`. Chosen: smallest diff, reuses the proven card sync logic and the legend's dropdown pattern, and removing Wall mode means `#status`/`#drawer`/`#legendp` no longer need a hiding branch at all.

## Files touched
`mission-control/public/index.html` only (CSS, markup, `S` state, `renderRail`, the escape/click handlers). `mission-control/test/mission-control.test.mjs` (word list). `mission-control/README.md` ("What you see").

## New pieces
`#bneeds` (top-bar button, count + amber/zero), `#nypanel` (dropdown, reuses `#nyl`), `#nynotice` (floating "new since page load" banner). A `seenNeeds` key-set plus a `watchSeeded` flag distinguish "present at page load" from "arrived since," because monitoring data (for error cards) loads one tick after tickets do and must not fire a false notice on first paint.

## Removed or simplified
`#rail`, `#nyh`, `#wallneeds`, `S.wall`, `setWall()`, `#bwall`, the `body.wall` CSS block, and every `!S.wall` guard (tooltips and census hover no longer need a Wall-mode exception, since there is no mode to suppress them for). `--rail` CSS var and its two media-query overrides. Net: one state flag, one function, and one layout mode gone; one small panel and a notice-tracking pair added.

## Risks
Panel positioning is computed from the button's `getBoundingClientRect()` in JS, not CSS — a reflow (window resize while open) needs a reposition call, which I'll trigger from the existing `renderRail()`/resize paths rather than a new listener, to avoid one more global listener. The "new since load" notice must not fire for errors that were already present but arrive on a later tick than tickets; handled by seeding `seenNeeds` from the first watch-informed render, not the first ticket-only one.
