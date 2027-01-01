# ACH-77: build report

Changed: mission control is one column of plain text with Home, Queue, Projects and Settings. One 150 KB file became
`index.html`, `page.js` and `page.css` (Tailwind 4.3.5, built by `mission-control/styles/build.sh`). No server route changed.
This try also fixed the last mine-theme word in `docs/08-phases.md` and put that page under the word test.

Removed or simplified: canvas wall, carts, sparks, role and crystal shapes, legend, hover tips, role pinning, "?" help,
needs panel, bar of places, the three overlay views, hand-rolled scroll restore. `README.md` rows: see the design note.

## Proof, by done-check line (`look.test.mjs` unless named; flows are in `tools/verify/flows.mjs`)
- 1: "the menu has Home, Queue..."; flow `looks`. Releases is not shown until its ticket.
- 2, 8: "Home shows what needs the owner...", "a warning stands on Home..."; flows `disk`, `filed`.
- 3, 4: queue and project tests in `board`, `waits`, `project-title`; flows `waits`, `projects`, `tabs`.
- 5: "Settings holds the agent limits..."; flows `workers`, `headcount`.
- 6, 13: "the long parts... are folded", "two hundred tickets...", "a server that does not answer...", the loading test in
  `board`; flows `ticket-popup`, `refresh`, `reload`, `loading`, `live-log`.
- 7: design note, checked by hand. 9, 10, 12: the word, contrast and stale-stylesheet tests.
- 11, 14: flows `looks` (360, 390, 820, 1440) and `pages`.
- Pictures: `.verify-evidence/looks-{narrow,phone,tablet,computer}-<page>-{light,dark}.png`.

## Flows and tests that went or moved
Flows `board`, `needs-you`, `done`, `overview`, `ticket`, `phone`, `tablet`, `ticket-popup`, `brand` were replaced by `pages`,
`projects`, `looks`, `refresh` and a new `ticket-popup`. The 1100 px width went with the chambers. Tests of chamber widths,
Done groups, the role row and the overlays went with those drawings.

## After the verifier's FAIL
- Open pages missed updates: the mark hashed `index.html` only. It now covers `page.js` and `page.css` (`update.test.mjs`).
- The queue was sorted by number: a ticket could stand above the one it waits for (`look.test.mjs`, the verifier's case).
- Both tests were committed failing first. Added the Claude plan words to Settings, dropped four unused test stand-ins,
  and fixed the "Overview" and "wall" leftovers and a lost space.

## Gate failures
- After the fix: mission-control tests and `guides.test.mjs` 308 of 308, `drive all` 41 of 41. The full gates were left to
  the orchestrator, as its note asked.
- Two earlier full gate runs during the fix ended 923 of 925 with six tickets building: `waits.test.mjs` "a ticket filed
  while a run..." and `stop.test.mjs` "stop 2: two tickets built side by side..." (ACH-83 covers them).
- A first version of the new mark broke two tests in `build.test.mjs` (12-character hash). The mark hashes the three hashes.
- The first gates run hit my ten-minute command limit and was cut off. Run again without it: `gates: ok`, 922 of 922.
- First `drive all`: 40 of 41, `pages` 390 "loading its data not met within 15000ms", with tests running beside it.
  `pages` alone passed, then all 41. Load is the likely cause (inferred).

## Not verified, and for the owner
- No "before" pictures: this run had no way to drive the old page.
- "Room" means no run is held by the limit; the window's start is known only while one is. Whoever merges second of this
  and ACH-76 keeps ACH-76's corrected numbers.
- A real phone or tablet, Safari, a screen reader, this machine's live data.
