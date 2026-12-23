# ACH-29 design

## Found
Mission control is one `index.html`. The wide-screen wall (`#frame`/`#stage`/`#cols`,
a CSS grid of 6 chambers) already fills the screen by default and already compacts
itself (`G.compact/narrow/micro` in `measure()`) once a chamber column gets narrow -
nothing gates that on viewport width. The bug is `@media (max-width:820px)`: it
forces `#frame` into a static column and `#stage`/`#cols` into a fixed 900px-wide
horizontally-scrolled "shaft", the treatment ACH-27 left behind for phones before
it grew its own `(max-width:600px),(max-height:500px)` rule. Below 820 that shaft
still wins, which is the whole left-column and Done-cut-off fault.
Other faults: `.dnm`/`.tl .ti`/`.ny .t` carry `overflow-wrap:anywhere` unconditionally,
so any card/chamber narrow enough to need a line break breaks mid-word; the
census renders a full role name in every `.cell` with no narrow-width fallback,
so a cramped cell ellipsis-truncates to "D...". `#legendp` has no phone override
(unlike `#nypanel`), so at 667x375 it still uses the desktop fixed box. The arrival
notice always anchors above `#pneeds`/`#bneeds`, with no case for a ticket's dialog
being open, so it lands mid-dialog. ~13 literal `title=` spots exist, several
duplicate what's already on-screen, a few (uptime dots, day bars, phase segments)
are genuinely hover-only.

## Shapes considered
For touch sizing: per-class size bumps duplicated across breakpoints, vs. one
`@media (pointer:coarse)` rule. Chose the pointer query - it is the actual axis
the ticket cares about ("whenever the pointer is coarse... with a fine pointer
the wide layout keeps today's sizes"), and it already existed, duplicated, inside
the phone-only query; moving it out serves both ranges from one place.
For title-only info: per-element tap handlers, vs. one delegated click listener
on `[title]` that opens the existing `#tip` bubble. Chose the delegated listener;
it is the smaller diff and covers every current and future title alike.

## Files touched
`mission-control/public/index.html` (CSS breakpoints, JS for tap-reveal/notice
placement/legend text), `tools/verify/flows.mjs` (new `tablet` flow, step 13 b/c
checks added to `phone`), `tools/verify/lib/layout.mjs` (two new geometry helpers,
`.dnm` added to the word-break check).

## Removed or simplified
Deleted the `@media (max-width:820px)` block outright (the shaft hack) rather than
narrowing it - nothing in it survives once the wall layout and the census/name
fixes land. Deleted the phone-only `overflow-wrap:normal` override for
`.tl .ti,.ny .t` once the base rule stopped using `anywhere`. Moved the six
touch-sizing declarations duplicated in the phone media query into the one
`pointer:coarse` rule instead of writing them a second time for tablet widths.

## Risks
No real iPad to check against; sizes are evaluated by CDP device-metrics emulation
only. The pointer:coarse control-size bump and the notice's dialog-aware placement
are new code paths with no prior test; I rely on the orchestrator's outside-sandbox
check and its screenshots to catch anything reasoned about but not seen.
