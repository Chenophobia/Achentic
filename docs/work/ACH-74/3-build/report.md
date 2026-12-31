# ACH-74 report

## Changed
A ticket, a note or a rejection filed while merges are under way is no longer lost when a merge is taken back.
Cause: `writeBase` checked the merge turn once and then waited (GitHub, alerts) before committing. A merge could
start in that wait, and undoing it removed the commit. `writeBase` now holds the merge turn until it is done.

## Removed or simplified
The separate branch for "an owner's merge is waiting" and its inner `apply` closure are gone: there is one path.

## Proof
- `a ticket, a note and a rejection filed while a merge is being checked are still there after it is taken back`
  (steps 1, 3, 4): pass. It also passes on the old code, because the turn was already checked at that point.
- `the same holds when GitHub answers slowly while the ticket is being filed` (steps 2, 3, 4): pass.
  On the old `pipeline.mjs` it fails: `main` has no `Filed meanwhile (from mission control)` commit, only
  `two blocked tickets / gates: one check on main takes a while / init`.
- `sh scripts/gates.sh`: exit 0, `tests 885, pass 885, fail 0`, `gates: ok`.
- Step 5: `orchestrator/README.md` now says intake holds the turn too. The ACH-69 build report left the branch at its
  merge, so it could not be edited; its sentence (filed tickets wait until no merge holds its turn) is true now.

## Gate failures
None. While writing the slow test, two runs failed on the test's own timing (filed before the builds started; waited
for a log line that only comes after the turn). Both fixed in the test.

## Behaviour to know
A finished ticket can now wait a few seconds behind intake, and no "waiting behind" line is shown for that wait.

## Not verified
- The browser check: the shell line that requests it was refused here; the orchestrator runs it. No screen changed.
- The real GitHub; the slow answer is a stand-in script.
- Seen in the code, not run, not fixed: `fill` can start a new ticket while a merge is being checked, and its branch
  then starts from the unchecked merge. If that merge is taken back, the new branch still holds it. Worth a ticket.
