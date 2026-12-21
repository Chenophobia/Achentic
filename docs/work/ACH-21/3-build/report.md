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
`ACHENTIC_PR_REVIEW` posts the checklist on its own PR; `status` prints `<ID>: merging in pull
request #<number>`. Removed/simplified: `doSync`'s leveling moved into shared `levelBase` (`gh.mjs`).

## How proven
`sh scripts/gates.sh` green, 272 tests, 15 in `ship.test.mjs`, against `fake-gh.mjs` extended with
`pr view/merge/close` and `run view --log-failed`: own PR + auto-merge; local mode unaffected;
`status` line; an independent ticket builds while one merges; a GitHub merge levels the base,
unblocks a dependent; a failing check sends back and re-ships; a moved base re-pushes;
closed-without-merging blocks it; `gh` down waits 5 minutes not a tight loop; reject and a
from-scratch restart (force-with-lease); checklist on the own PR; a leftover commit logged; a
filed-while-open ticket survives levelling into the next ticket's own branch; a levelling conflict
leaves the base untouched and stops the run.

## Orchestrator review and the fix
First review: FAIL on done-check 9 — no test for a leftover commit surviving levelling, and
`settleMerged` deleted the branch and marked the ticket merged even when `levelBase` conflicted,
instead of leaving the base untouched and stopping the run. Fixed: `settleMerged` now returns
whether levelling succeeded; `reconcile`/`syncMerging` carry that as `stop`, and `runOnce` returns
`"stopped"` without building anything else, leaving the ticket `merging` for a human to resolve.
Added the two tests above, reproducing each gap first.

## Not verified
No real `gh`/GitHub here. Assumed: `gh pr view --json` field names/shapes; a failed check's
`detailsUrl` contains `/runs/<id>/`; `gh pr merge --auto --squash` works once required checks are
on. `bringUpToDate`'s conflict branch still has no dedicated test, though it reuses the `sentBack`
path the failing-check test exercises. Playbook: figure-it-out for the build, bug-fix for the
orchestrator's finding.
