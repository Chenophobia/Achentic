# ACH-20 report

## What changed and why

`doSync` in `orchestrator/lib/publish.mjs`, on finding the published PR
merged with no recorded push (`state.getPublished()` empty), used to run
`git reset --hard origin/<default>` unconditionally — destroying any local
commit on `base` not yet on the default branch. It now first checks whether
`base`'s files already match the default branch's; if they don't, it logs
one line and leaves `base` and the published branch untouched, letting the
next `publish()` push and open a PR carrying the extra work instead. If they
do match, it resets and records the push exactly as before.

The branch-deletion check no longer fires just because `origin/<publish>`
exists: it now deletes only when that ref still points at the sha the
orchestrator itself recorded as pushed (`state.getPublished().sha`). A
branch that was pushed again for a later round, before this sync ran,
no longer gets deleted out from under that later round.

The catch-up rebase for the "ticket merged locally after the push" path
now passes `--rebase-merges`, so a ticket branch that brought the base
into itself before being merged keeps that merge shape during replay
instead of being flattened, matching this repo's own convention of
merge-commit tickets.

## Removed or simplified

Nothing to remove — the fix replaces one unconditional block with a guarded
one of about the same size; see `design.md`'s "Removed or simplified" for
why there was nothing else to subtract here.

## How it was proved

- `sh scripts/gates.sh` — green (comment check + full test suite, 271 tests).
- `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` — 271 pass, 0 fail, with `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1` (the test harness's own `git()` helper already sets these).
- Checked out the pre-fix `publish.mjs` (via `git show HEAD:...`) with the new tests in place and reran them: the done-check 1 test failed with the ACH-2 verdict file gone after `syncBase` (asserting `git show main:docs/work/ACH-2/...` — the sha after sync no longer matched the pre-sync sha, i.e. the hard reset ran and dropped it), and the done-check 2 test failed because the branch was deleted unconditionally. Restored the fix and confirmed all new and existing tests pass.
- New tests added, one per done-check 1, 2, 4, 5 (done-check 3 is the same reset-guard exercised by check 1's test; done-check 6 is the untouched existing suite, all still green).

## Gate failures and how they were resolved

None — gates passed on the first run after the fix.

## What could not be verified

- Real `gh`/GitHub behavior (merged-PR detection, branch deletion) is only
  exercised through the repo's `fake-gh.mjs` stand-in, as the done-check
  requires; not run against actual GitHub.
- The orchestrator's actual "bring the ticket branch up to date" step was
  not run end-to-end; the done-check 5 test constructs the same branch
  shape (a merge of `base` into a ticket branch before that branch is
  merged back) by hand with plain git commands to exercise the replay path.

## Round 2: bug fix

The verifier's PASS+NOTES verdict flagged one stale sentence: `design.md`'s
"Files touched" section said `squashMerge` was "extended to carry a head
sha," but the diff never touched `squashMerge` — a separate `handMerge`
helper was added instead, and the deletion check compares against
`state.getPublished().sha`, not a sha carried by either helper. Fixed by
correcting that sentence in `design.md`; no code changed, since the
verifier found the logic itself correct (`VERDICT: PASS+NOTES`, all six
done-checks and the typing/comments/subtract/lean/notes checks PASS).
Proved by rereading the corrected sentence against the actual diff
(`git diff ec8f6c5~1 ec8f6c5 -- orchestrator/test/publish.test.mjs`): it
adds `handMerge`, not `squashMerge`.
