# ACH-62 report: the board is always one click away

## Changed, and why
- Closing called `history.back()`, which does nothing in a tab opened from a link or reloaded. `showBoard()` now goes back only
  when the entry below is the board of the chosen project; otherwise it replaces the address with the board.
- Every way out uses it: Close, Escape, backdrop, Wall, the Overview and All tickets buttons, and the logo, now a link.
- The ticket pop-up starts below the top strip, at all widths, so the logo can be pressed. On a phone it no longer fills the screen.
- Until the first data arrives the board, Overview and All tickets say "Loading…", and no "working" count is shown.
- A ticket opened from All tickets or the Overview now closes to the board, not to that list (point 4).

## Removed or simplified
`closeDetail`, `toggleOverview`, `toggleBooks` and the separate Wall and Escape branches are one `showBoard()` and one `toggle()`.

## Proof
- `sh scripts/gates.sh`: ok, 757 tests. The 13 new tests in `board.test.mjs` fail on the old page and pass now.
- `drive.mjs all`: 61 of 61. The new `board` flow against the old page fails on points 1 to 5 and 7 at 1280, 820 and 390.
- Pictures in `.verify-evidence/`: `board-overview-direct-<width>`, `board-after-logo-<width>`; the old page's in `before/`.

## Failures on the way, and how each was resolved
1. `board` at 820, and the update bar's Reload at 1280: the headless tab drew no frame, so the page's `--top` and `--tabsh`
   were stale. The flow now draws a frame before it reads or presses.
2. `phone`, "Try again overlaps" text: a label scrolled under the pinned button. The overlap check now treats that row as its
   own layer while it is pinned, as it does the bottom bar.
3. `ticket-popup`, "× overlaps ✓ pass": text scrolled out of view. The check now clips text to its scroll box, as it did buttons.
4. `ticket-popup`, free end of the body: I had moved that space from padding to a margin. Reverted; the assertion is unchanged.

## Existing checks edited (please look at these)
- The two overlap rules in items 2 and 3 (`lib/layout.mjs`).
- Phone pop-up: "fills the screen" is now "fills the screen below the top strip".
- `merged`: Close now lands on the wall, so the extra `history.back()` is gone.
- Four neutral clicks moved from `#brand`, now a link, to `#top`.

## Not verified
- A real iPhone or iPad, a tab restored by the browser or after sign-in, a screen reader, a slow (not silent) server.
- While a ticket is open the modal pop-up keeps the keyboard from the logo; Escape and × close it.
- While loading, the phase heads, "Needs you" and the All tickets heading still show 0.
- Seen in the old code, not changed: a ticket renumbered while All is chosen loses its project from the address.
