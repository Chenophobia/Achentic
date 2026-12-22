# ACH-27 design
## Found
`index.html` is one file: the wall is a canvas (`#cav`/`#fx`) painting a mine
behind a real DOM grid `#cols > .col > .phd/.chb`, where `.chb` holds the same
`.tl` cards (`cardItem()`) and the Done chamber's grouped gold bars
(`doneGroups()`). `measure()` divides width by 6 for every size; a narrower
`@media (max-width:820px)` already turns `#cols` into a 900px horizontal-
scroll strip. `renderRail`/`setOverview`/`setBooks`/`openDetail` already own
Needs-you/Overview/All tickets/the ticket panel via body classes; nothing new
is needed there. `drive.mjs` runs every flow at a fixed `WIDTHS=[1440,1100,
390]`, height 900; `cdp.setViewport` never sets touch per flow.
## Shapes considered
1. A second phone-only render path mirroring the desktop one. Rejected:
   doubles every future card/format change.
2. Make the canvas/pixel math itself responsive to phone widths. Rejected:
   the arches/cart animation read as nothing stacked; needs a second mode
   anyway.
3. **Chosen:** one DOM, one set of render functions; a new `@media
   (max-width:600px),(max-height:500px)` block hides the canvas and reflows
   the *same* `.col`/`.phd`/`.chb`/`.tl` into a vertical shaft (`:has()`
   collapses an empty level), the same `#nypanel`/`#overview`/`#books` into
   full screens, the same `<table>` into a list via `order`/`flex` on its
   cells. A fixed `#pbar` (Wall/Needs you/Overview/All tickets) calls the
   existing `setNeeds`/`setOverview`/`setBooks`; a `MutationObserver` on
   `body.className` keeps its "current place" mark in sync with no new call
   sites. A duplicate `#census-m` mount (same `sync()` call, second target)
   lets census scroll away on phone, stay fixed on wide screens.
## Files touched
`mission-control/public/index.html` (CSS + small DOM/JS additions),
`tools/verify/flows.mjs` (new `phone` flow + `layoutSound`, four `width ===
390` blocks re-checked), `tools/verify/drive.mjs`+`lib/cdp.mjs` (a flow can
declare its own sizes/touch), `mission-control/test/support/demo-home.mjs`
(one 12+-word ticket title).
## Risks
Font/column-width bumps stay scoped to the new media query ("nothing above
phone sizes"). `:has()` needs a recent Chrome, unverified without a real run.
No browser runs in this sandbox — reasoned from the DOM/CSS, not seen.
## Removed or simplified
No second ticket-card/Needs-you/All-tickets renderer: phone reuses the
existing functions and DOM, styled differently. `clock()` gets one added
option (`hour12:true`) instead of a new formatter. `.parr` arrows are
hidden, not replaced.
