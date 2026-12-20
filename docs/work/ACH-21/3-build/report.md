# ACH-21 build report

## What changed
`ACHENTIC_MERGE=pr` (remembered, default `local`) ships every would-be merge as the ticket's own
pull request: new `lib/ship.mjs` pushes `agent/<ID>`, opens or reuses its PR, asks `gh` for
auto-merge with a squash, sets the ticket `merging` with its PR number. `land`/the "merge" decision
go through new `decisions.mjs#shipOrMerge`, picking `shipTicket` or the old `merge` by
`config.merge`. `runOnce` polls every `merging` ticket first (`syncMerging`): merged levels the base
and unblocks dependents; a failing check or moved base sends it back (`resume`) or re-pushes;
closed without merging blocks it; `gh` down leaves it `merging` and logs. `runAll` treats
`merging`/`resumed` like `merged`, waiting 30s (5 minutes after a `gh` failure) when idle with
something merging. Reject on a `merging` ticket closes its PR and deletes the branch.
`ACHENTIC_PR_REVIEW` posts the checklist on each ticket's own PR here; `status` prints
`<ID>: merging in pull request #<number>`.

Removed or simplified: `doSync`'s rebase-onto-origin leveling moved into a shared `levelBase` (new
`lib/gh.mjs`, with the duplicated `gh`/`defaultBranchOf` helpers) instead of a second copy.

## How proven
`sh scripts/gates.sh` green: 270 tests (257 before, 13 new in `ship.test.mjs`). Against `fake-gh.mjs`
extended with `pr view/merge/close` and `run view --log-failed`: own PR + auto-merge requested;
local mode unaffected; `status` line; a run builds an independent ticket while one merges; a GitHub
merge levels the base, marks merged, deletes the branch, unblocks a dependent; a failing check
sends back and re-ships on the same PR; a moved base re-pushes; closed-without-merging blocks it;
`gh` down waits 5 minutes not a tight loop; reject and a from-scratch restart (force-with-lease);
the checklist on the own PR; a leftover commit logged.

## Gate failures and how resolved
Two self-inflicted test bugs, not gate problems: a retry test reused one `PASS` constant for both
verifier passes, so `close()`'s commit found nothing changed — gave the retry a distinct text; a
stray assertion referenced an undefined helper left over from an edit — rewritten.

## Not verified
No real `gh`/GitHub here. Assumed: the `gh pr view --json` field names/shapes; a failed check's
`detailsUrl` contains `/runs/<id>/`; `gh pr merge --auto --squash` works once auto-merge and
required checks are on. `bringUpToDate`'s conflict branch has no dedicated test, though it reuses
the `sentBack` path the failing-check test exercises.

Playbook: figure-it-out, since no single poteto-mode playbook fit a change this wide.
