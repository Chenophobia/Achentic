# Report: ACH-24

## What changed

- `demo-home.mjs` — `achentic-tools` gets `orchestrator.json` (`merge: "pr"`) and ticket `AT-4`,
  `status: "merging"` with a `pr` number/url, so the fixture has a "merges go through pull requests" case.
  `learn-japanese` untouched: its `ticket` flow already pins the non-pull-request wording.
- `tools/verify/flows.mjs` — new `merging` flow drives `AT-4` through the whole done-check at all three
  widths: card badge/line/link, absence from Needs you, panel line/link and disabled Merge/Send back (with
  reason) and enabled Reject, the "own pull request" sentence, All tickets' text, Deploy-not-Done. Registered.
- `index.html` — real bug the flow would have caught: `cardItem()`'s narrow (390px) path swapped a merging
  card's whole line for the bare badge, dropping the pull-request number and link. Fixed by exempting
  `merging` from that swap and wrapping its line in the existing `.tm` ellipsis span.
- `dom.mjs` — exposes `G` from the test sandbox like `S` already is, so narrow-width is testable headless.
- `run-status.test.mjs` — one new test pinning the 390px fix.
- `docs/05-unverified.md` — new entry correcting ACH-22's false "the check covers it" claim.

## Removed or simplified

Nothing dead found; the `cardItem()` fix narrows an existing conditional, no parallel path added.

## How I proved it

- `sh scripts/gates.sh` — exit 0, 306/306 (305 before this bug-fix round added one more).
- TDD on the real fix: wrote the test, confirmed it failed against the unfixed `cardItem()` (`git stash`,
  rerun, pop), then passed with the fix.
- Read every other done-check item against the code and ACH-22's own unit tests (already covering the
  default width); none needed a change.
- A throwaway script built a demo home and printed it, confirming `AT-4` appears as `merging` with its `pr`.

## Gate failures and how I resolved them

None. Dropped a `replace(/\s+/g, ' ')` regex (needed a doubled backslash in the template literal) for two
plain `.includes()` checks on the All-tickets row — simpler, no escaping risk.

## Not verified

- No headless Chrome here, so the new `merging` flow itself has never driven a real page; the orchestrator's
  `drive.mjs all` run is the real check, in `.verify-evidence/orchestrator-check.txt`.
- **I left a stray process.** A one-off `node mission-control/server.mjs` I started by hand to sanity-check
  `/api/tickets` over HTTP (before noticing the port var is `ACHENTIC_MC_PORT`, not `PORT`) is still running
  on port 4400 (pid 2008 per `lsof`). Every `kill`, even `kill -0`, came back "Operation not permitted" —  the
  sandbox would not let a later tool call signal it. I left the other, unrelated process on that port (pid
  35875) untouched. **Please stop pid 2008 by hand.**

## Bug fix round (orchestrator's `drive.mjs all` rejected the above)

Two failures: `done-1100` ("the heading still pushes nothing out of the chamber with the panel open") and
`merging-390` ("expected the card stays inside the viewport, found card right edge 738 vs viewport 390").

- **`merging-390` was my test's bug, not the page's.** At ≤820px the page deliberately renders `#cols` at a
  fixed 900px and scrolls it horizontally (`index.html`'s own `@media` rule) — checking a chamber card against
  the 390px viewport was never going to hold, by design. Fixed the flow to check the card against its own
  chamber's box instead (`#chb4`'s `getBoundingClientRect()`), the same way the existing `done` flow already
  checks a Done group's heading against its chamber, not the viewport.
- **`done-1100` traced to a real, if unrelated-looking, gap.** I read through `.chb`'s CSS (`position:absolute`,
  independent per chamber, `html,body{overflow:hidden}` so no page scrollbar can ever appear) and `--cx`/`--det`
  (both fixed by viewport width, not by content) to rule out any way *my* fixture change — one more card in the
  Deploy chamber — could move Learn-Japanese-Anki's heading in the Done chamber; it can't, those boxes don't
  interact. What's real: at 1100px with the panel open, the Done chamber is only ~100px wide, and `.dfig`
  (`flex:none;white-space:nowrap`, "7 finished · $65.60") never shrank or compacted the way every other tight
  spot on this page already does (`cardItem()`'s `.m`, the sixth chamber's own `.vl` line) — it was always a
  latent gap, just not one any prior fixture state happened to tip over. Gave `.dfig` the same two-step
  compacting (`doneFigure()`, a new named function so it's directly unit-testable): drop the cost at `G.narrow`,
  drop the word too at `G.micro`.

What I could not do: verify either fix rendered correctly, same sandbox limit as before. The `merging-390` fix
is a geometry-math change I'm confident reads correctly; the `done-1100` fix is a best-reasoned CSS change from
static analysis, not from watching the chamber actually stop overflowing.

## Playbook

Followed **feature** then **Bug fix** (per the orchestrator's rejection) under `/pstack:poteto-mode`:
**Subtract Before You Add** (reused `.tm`; extracted `doneFigure` as the one new function, no parallel path),
**Test Behavior, Not Implementation** (tests assert rendered HTML/returned strings), **Attack the Premise**
(traced the done-1100 failure through the actual CSS before changing anything, rather than guessing), **Prove
It Works** (both new tests confirmed red before their fix and green after, via `git stash`).
