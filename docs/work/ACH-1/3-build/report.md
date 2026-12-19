# ACH-1 build report

## What changed and why
`mission-control/public/index.html`: removed the left `#rail` column and Wall mode; added a `#bneeds` top-bar button (count, amber/muted-zero) that opens a fixed dropdown `#nypanel` holding the same `#nyl` cards the rail had, moved `#newt` (+ New ticket) into the top bar, and added `#nynotice`, a floating banner for a ticket/error that starts needing you after the page has loaded. Updated `mission-control/README.md`'s "What you see" table and `mission-control/test/mission-control.test.mjs`'s page-text assertions (drop "Wall", assert its absence).

## Removed or simplified
`#rail`, `#nyh`, `#wallneeds`, `S.wall`, `setWall()`, `#bwall`, the `body.wall` CSS block and its two media-query overrides, and every `!S.wall`/`S.wall` guard in `renderChambers`, `renderCensus`, and the `cols`/`census` hover handlers — simplified to drop the dead condition now that there's no mode to suppress tooltips/highlighting for. One state flag and one function net disappear; the rail's separate `#nys` summary sub-line is gone too (the count now lives only on the button).

## How I proved it
Delegated the single-file diff to one `pstack:poteto-agent` (code-coupled work, one owner per the Feature playbook), then verified independently: read the full diff; confirmed no `grep`-able leftover `Wall`/`wall`/`rail` references; extracted and `node --check`'d the inline script for syntax; traced the `seenNeeds`/`watchSeeded` notice logic by hand against the refresh/monitoring-promise timing to confirm first-load error cards don't falsely fire the "new" notice; ran `node --test mission-control/test/*.test.mjs` (39/40) and `sh scripts/gates.sh` (149/150) myself, matching the agent's numbers.

## Gate failures and how resolved
One failure in both runs: `review.test.mjs`'s "approving a ticket has the orchestrator merge it locally, with no agent and no push." Confirmed pre-existing and unrelated — it fails identically on the branch's prior commit (before any ACH-1 edit existed), it lives in orchestrator merge logic this ticket never touches, and `git stash` reproduces it on a clean tree. Not fixed, per CLAUDE.md: a ticket doesn't patch over a gate it didn't break.

## What I could not verify
Everything pixel-level: the done-check's exact widths (1440/1100/390), the amber/muted colours actually rendering, the panel's on-screen position under the button, whether the notice visibly appears "for a few seconds" and scroll position truly surviving a live 5-second refresh in a browser. This sandbox cannot start Chrome; I tried running the demo server directly to curl it as a secondary check, but the permission layer declined the background server command, so verification stopped at: code reading, syntax check, and the test-harness's own in-process HTTP fetch (which exercises the real server and the real page bytes, just not a rendered DOM). The orchestrator's post-build browser drive (`.verify-evidence/orchestrator-drive.txt`) is the first real look at items 1, 2, 3 (positions/colours), 5 (scroll-position-across-refresh), 7 (notice timing), and 10 (wrap at 390).
