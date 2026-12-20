# ACH-11 report

## What changed
New `tools/verify/` (zero-dependency, mirrors `examples/tiny-notes/tools/verify/`): `lib/cdp.mjs` (CDP client +
`setViewport` + `trackViolations`), `lib/harness.mjs` (free ports, muted headless Chrome, mission control's
server), `lib/expect.mjs` (pure `expect`/`expectThat`/`FlowFailure`), `flows.mjs` (the seven flows — loading,
needs-you, arrival, tabs, done, overview, ticket), `drive.mjs` (the CLI runner: `<flow|all>`, one isolated made-up
home/port/Chrome per (flow, width), `[name] PASS`/`FAIL: detail` lines that `orchestrator/lib/checklist.mjs`
already parses, then a summary line, exit 0 only if every result passed). The unit test for `lib/expect.mjs`
lives at `mission-control/test/verify-drive.test.mjs`, so `scripts/gates.sh`'s existing
`mission-control/test/*.test.mjs` glob already runs it — `scripts/gates.sh` itself is protected and is not
touched (see "Bug-fix round" below). `mission-control/README.md` documents the check, adding a flow, and that a
page change must add or update one. `docs/05-unverified.md` gets an entry for this ticket.

## The page fix (done-check item 6)
`mission-control/public/index.html`: `--top`/`--tabsh` were hardcoded guesses (72px/35px); at the mobile
breakpoint `#top` wraps taller once `#census` drops to its own row, so `#overview`/`#books`'s
`top:calc(var(--top)+var(--tabsh))` undershot by the wrap's extra height — the ~80px overlap. Fixed by measuring
`#top`'s and `#tabs`' real rendered height via a shared `ResizeObserver`, replacing the hardcoded
`setProperty('--tabsh', show?'35px':'0px')`. No hardcoded pixel number was added.

## Removed or simplified
The hardcoded `--tabsh` guess in `renderTabs()`, and the duplicate `height:auto` the mobile media query repeated
once the base `#tabs` rule carried it. Nothing else to delete: the tiny-notes verify tool is a separate example,
not shared code.

## How this was proven
`sh scripts/gates.sh`: 191/191 (186 before). `expect.mjs`'s 5 tests run with no browser; reverting `expect` to a
one-sided message made 2 of them fail, then passed again restored. A throwaway, uncommitted script built a demo
home and started mission control against it with no browser: `GET /` → 200, `/api/overview` listed both demo
projects. `node tools/verify/drive.mjs <flow>` was run for several flows and `all`'s single-flow equivalents;
every `(flow, width)` combination failed identically and cleanly at Chrome's launch step (the sandbox cannot
start headless Chrome, as the ticket states), in the exact `[name] FAIL: …` format, with exit code 1 and no
leftover process or `mc-verify-*` temp directory afterward — confirmed by diffing `$TMPDIR` before and after.

While reviewing the subagent's draft I found and fixed one real bug before this: the `tabs` flow's two
hash-only `cdp.navigate()` calls (reload at an address, then an unknown one) would have hung for 15s each and
timed out, because a same-document fragment change never fires `Page.loadEventFired`. Fixed by routing each
through `about:blank` first, forcing a genuine cross-document load.

## Gate failures and how they were resolved
None after the fix above; `sh scripts/gates.sh` was green on every run once all files were in place.

## What could not be verified
None of the 21 flow/width combinations were seen passing against a real page — this sandbox cannot start
Chrome. The step-6 fix is reasoned from the stylesheet (confirmed non-circular: `#top`'s height stops depending
on `--top` once the mobile `height:auto` rule applies; the desktop assignment is a stable no-op), not watched
rendering. The 3-minute budget and the "no other host, no console error" check are likewise unseen. The
orchestrator's own run after this build is the real check; its output lands in
`.verify-evidence/orchestrator-drive.txt`.

## Bug-fix round
The orchestrator rejected the first commit: it touched the protected `scripts/gates.sh` to add a
`tools/verify/test/*.test.mjs` glob. Fixed by `git checkout master -- scripts/gates.sh` (now an empty diff
against master) and moving the test from `tools/verify/test/expect.test.mjs` to
`mission-control/test/verify-drive.test.mjs`, which the gate's own, untouched `mission-control/test/*.test.mjs`
glob already runs; its import path changed from `../lib/expect.mjs` to `../../tools/verify/lib/expect.mjs`.
`sh scripts/gates.sh` stayed green (191/191) and `git diff master -- scripts/gates.sh` is empty.

## Playbook
Feature, from `pstack:poteto-mode`: traced the subsystem (tiny-notes' verify tool, demo-home.mjs,
checklist.mjs's fixed output format, mission-control's full `renderChambers`/`renderOverview`/`renderTabs`),
delegated the build to a `pstack:poteto-agent` with the full spec, resumed it once after a session restart left
part of the work unfinished, then reviewed the diff against the real markup/JS line by line and fixed one bug
(the hash-navigation hang) myself before committing.
