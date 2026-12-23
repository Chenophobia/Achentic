# ACH-46 report
## What changed and why
- Mission control took any held lock for a run. The run now locks with `lock({ run: true })`; any other taker leaves `lock/errand`, and `runHolds` ignores those. A pid-only lock still counts as a run.
- A ticket whose record says merged or rejected, or whose verdict is on the base branch, is dropped from the running list, whoever holds the lock.
- While a one-ticket run is on `agent/<id>`, its verdict is looked for on the base branch, so its own unmerged verdict does not end "building".
- The server's `applySoon` is unchanged: any holder still makes a decision wait.
## Removed or simplified
`alive`, `lockHolder` and `orchestratorRunning` are gone from `data.mjs`. The lock's reading lives once, in `state.mjs`.
## Proof
`mission-control/test/lock-holders.test.mjs`, 18 tests, one for each of the five programs by name.

On the old source (`git archive 1c71173` plus the new test file), `tests 18, pass 1, fail 17`:
```
✖ while the live check holds the lock, a merged ticket stays Done and no run shows as at work
  +     run: 'building',
  -     run: 'stopped',
  +       'A-2 building 4',
  -       'A-2 merged 5',
```
After: all 18 pass.

Merged `master` (ACH-45). The one conflict was in `docs/05-unverified.md`; both sections are kept.
`sh scripts/gates.sh` on the merged tree:
```
gate: tests
ℹ tests 478  ℹ pass 478  ℹ fail 0
gates: ok
```
Orchestrator check through check-request: `drive: 50 flow(s) passed`, exit 0. No layout changed, so no screenshots were compared.
## Gate failures
- One gates run had 473 of 474: `ship.test.mjs`, "a failed check and a closed pull request…", `git commit` failed. It passed alone and with its file (24 of 24), and the next full run was green. I did not find the cause.
- My server test first expected one machine at work under a run. It is two (logistics and builder). Test fixed.
## Not verified
- The live machine: no real hourly check was watched against a running mission control.
- A running copy updated under a run. Only the pid-only lock it leaves behind is tested.
- Old errand processes still write a pid-only lock and read as a run until the new code is in place.
- A reader could miss the marker if an errand unlocks between its two file reads. Not tested; a finished ticket is filtered anyway.
- A real run between tickets still names the last started ticket if it is not finished. This is unchanged.
