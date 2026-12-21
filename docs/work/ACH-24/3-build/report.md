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

- `sh scripts/gates.sh` — exit 0, 305/305 (304 before).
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

## Playbook

Followed **feature** under `/pstack:poteto-mode`: **Subtract Before You Add** (reused `.tm`, no new CSS),
**Test Behavior, Not Implementation** (test asserts rendered HTML), **Prove It Works** (red before the fix,
green after, via `git stash`).
