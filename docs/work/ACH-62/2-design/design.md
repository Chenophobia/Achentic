# ACH-62 design: the board is always one click away

## Found
- Root cause: every closer (`closeDetail`, both toggles, Wall, Escape) calls `history.back()`. In a deep-linked or reloaded tab there is nothing (or another view) underneath.
- The logo is a plain `div`. The ticket pop-up is a modal `<dialog>` that covers the logo at 820 and the whole screen at 390.
- Before the first answer, `#totn` is a literal `0`, and Overview renders "No project has run yet" from empty state.

## Shapes
1. Close always `replaceState`s the board. Smallest, but every open and close leaves a second board entry, so Back looks dead.
2. Track history depth and `history.go(-n)`. Async, and wrong after a project switch.
3. **Chosen:** one `showBoard()`. A view pushed from the board marks its history entry `{ over: project }`. If the mark matches the
   chosen project, `back()` (as today, clean history); otherwise replace the address with the board and render it.
   `replaceRoute` writes `null`, so a project switch or renumber drops the mark and falls to the safe path.

## Pop-up and logo
The pop-up starts below the top strip (all widths). A click on the logo then lands on the backdrop, which already closes.
It stays modal, so the keyboard cannot reach the logo while a ticket is open (Escape and Close do).

## Loading
Empty `#totn` hides "working" by CSS. Board, Overview and All tickets say "Loading…" until `S.loaded`. The error banner is unchanged.

## Removed or simplified
- `closeDetail`, `toggleOverview`, `toggleBooks` and the Wall and Escape branches fold into `showBoard()` and one `toggle`.
- Phone pop-up loses its safe-area top padding, since it no longer reaches the top of the screen.

## Files
`mission-control/public/index.html`; `mission-control/test/board.test.mjs` (+ `support/dom.mjs` keeps `history.state`);
`tools/verify/flows.mjs` (new `board` flow) and `lib/layout.mjs`; `mission-control/README.md`; `docs/05-unverified.md`.

## Risks
- Existing checks encode old behaviour, to update openly: the phone pop-up fills the whole screen; flows click the logo as a
  neutral spot; one flow expects Close to return to All tickets.
- A ticket opened from All tickets or Overview now closes to the board (point 4), no longer back to that list.
