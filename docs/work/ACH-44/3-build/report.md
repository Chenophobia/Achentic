# ACH-44 build report

## Changed
- The pop-up's button is the size of its label (at most 280px), centred, not underlined, under the title.
  On a phone it is still the full-width 44px row.
- The review checklist wraps inside its column. It no longer shares the class `checks` with the uptime strip.
- Phone: one rule under the title; the body leaves 65px for the action row, or 24px when there is none.
- Preview starts again when the running one is at another commit than the ticket's button stands for.
- `needs-you-open` waits for the second project's ticket and opens it.
- Removed or simplified: see the design note.

## Proof
- `sh scripts/gates.sh`: 456 tests, `gates: ok`.
- `node tools/verify/drive.mjs all`: `drive: 50 flow(s) passed`, exit 0, 6 min 9 s.
- New checks on the old page (master's `index.html`, `preview.mjs`, `data.mjs`):
  - 1: `the button's label is not underlined to be "none", found "underline"`; "Try again" 1078px wide.
  - 2: `every row's mark lies whole inside the body`, 133 elements past the edge.
  - 4: all three `preview` widths, `found LJA-5 e23a678 ok` where the merge was `7f12b12`.
  - 5: `one rule under the title to be 1, found 2`, band 17px, free 132px against a 65px row.
- Overview at 1440x900: `shots/overview-1440x900-before.png` and `-after.png`. The strip is the same.
  They come from `needs-you-open`, the flow with an uptime monitor; the `overview` flow has none.
- By eye, `shots/popup-*`: at both sizes the finished ticket has one gold button, desktop under the title
  and phone across the bottom. Every mark is whole and the long reason wraps (3 lines wide, 11 on the phone).

## Failures and how they were resolved
- The unfinished commit never had browser checks for 1, 4 or 5. Written.
- Its phone selector `#db:has(.dacts .btn)` never matched (`free 24px, row 65px`). Now `#detail:has(...) #db`.
- Its `display:inline-flex` on every `.btn` would have shown the hidden "Jump to newest". Moved to `.dacts`.
- `ticket-popup` stopped at its first geometry failure, hiding the rest. Those assertions now collect.
- My All tickets assertion counted the title cell, which wraps by design. It now leaves that cell out.

## Not verified
- A real finger, a real phone and a real safe-area inset: headless Chrome only.
- The pop-up with a real 73-row ticket, and a real project's preview command restarting on its own port.
- A branch that moves while its preview is still building: the waiting tab would wait out its ten minutes.
