All checks done. The repo is untouched (clean, still on `agent/ACH-37`); scratch work lived only under `/tmp`. No processes left running.

## What I ran

- `sh scripts/gates.sh` → green: **341 tests pass, 0 fail**, "no comments found".
- New tests against **old** lib code (scratch copy, master's `gh.mjs`/`publish.mjs`/`ship.mjs` overlaid on HEAD's tests):
  - ship "settling a merge does not stop…" → **fails** `'merging' !== 'merged'` (done-check 1).
  - publish "an older, already-merged pull request…" → **fails** with the wrong base sha (done-check 6).
  - Both pass on the new code.
- Read the full three-way diff, the design note, the build report, and the ticket.
- Orchestrator's own check (`.verify-evidence/orchestrator-check.txt`): `drive: 42 flow(s) passed, exit 0`.
- Topology check on the `ACH-39.md` deletion and the `#41` overlap.

## What I found

- **The two real faults are fixed and proven.** The 00:11 case (a squash already holding a file's final text) now takes the `git merge-tree --write-tree` reset path instead of replaying earlier edits; the 05:43 case is gated by `pull.headRefOid !== since`. Each has a new test that fails without the change.
- **`levelBase` is sound.** The reset check compares `merge-tree`'s first line to the target tree and guards `undefined` (merge-tree conflict → skip reset); the conflict branch collects `--diff-filter=U` paths *before* `merge --abort` and caps at ten. The `since === undefined` reset branch was removed and subsumed by the tree check — a genuine subtract.
- **`ACH-39.md` "deletion" is a two-dot artifact**, not a change: `git log master..HEAD -- tickets/ready/ACH-39.md` is empty; master gained that file after this branch was cut. The three-dot diff introduces only the ACH-37 lib/test changes plus the `ACH-37.md`/`ACH-38.md` ticket files. **No duplication of `#41`** — that PR added only ticket files, not code.
- **Typing/comments clean**: `.mjs` only; no `any`, cast, non-null, or JS comment added (grep hits were prose " as it"/"has not" inside log strings).

## What I could not check

- **The merge-fallback-clean recovery (done-check 3's distinctive path): "when replaying conflicts, by a merge … when that merge is clean, the run goes on."** The replay path and the "later settle with a merge commit in the base" are covered by existing tests (ship:218, publish:324); the conflict-stop branch is exercised by ship:234 and publish:359. But the clean-merge recovery itself has **no dedicated test** and the author's report lists only two new tests, short of the ticket's "tests for steps 1 to 5, each failing without the change." I could not run a live probe: the sandbox auto-denied file writes and flagged `git -C`/`cd` for hook safety. By code reading the path is a plain `git merge -q --no-edit`, correct, and its sibling conflict branch is proven to be reached — so I judge it correct but unverified by a run.
- **Done-check 4's path-naming** (`(paths…)` suffix, ≤10) exists in the diff but no test asserts the suffix, only the stop.
- Real `gh` `headRefOid` freezing after a branch is deleted/reused — tested only against the fake, as the report states.

None of the above is a proven defect.

CHECK done-check 1: PASS - new ship test reproduces that night and now ends "merged" with the run continuing; it fails `'merging'!=='merged'` without the change.
CHECK done-check 2: PASS - the reset-no-replay path is driven by the new ship test and publish:288, and the `merge-tree`-equals-target-tree check is in the diff.
CHECK done-check 3: N/A - the replay and later-settle-with-merge-commit sub-paths hold in tests 218/324, but the merge-when-replay-conflicts-and-merge-is-clean recovery has no test and the sandbox blocked a live probe, so that sub-behavior is correct by reading but unverified by a run.
CHECK done-check 4: PASS - ship:234 and publish:359 prove only a conflicting merge stops the run; the ≤10 conflict-path list is in the code but not asserted by a test.
CHECK done-check 5: PASS - publish levels by the same three steps (publish:288 reset/caught-up, publish:359 conflict), and "could not bring … back in line" appears only on the conflict.
CHECK done-check 6: PASS - new publish test keeps the un-pushed ACH-2 ticket and its branch, failing with the wrong base sha without the change.
CHECK done-check 7: PASS - the `headRefOid !== since` guard makes the start ignore an older merged pull, and the test confirms the base never lands on a commit missing the ticket file.
CHECK typing: PASS - `.mjs` only; the diff adds no `any`, cast, non-null assertion, or ts-ignore/ts-expect-error.
CHECK comments: PASS - no comment is added to any JS; the grep hits are prose inside template-literal log strings.
CHECK subtract: PASS - the old `since === undefined` hard-reset branch in `levelBase` is removed and subsumed by the single `merge-tree` check.
CHECK lean: PASS - no near-duplicate; `#41` carried only ticket files so the lib fix is new, and the removed branch leaves no dead code.
CHECK notes: PASS - the design note and build report accurately describe the code, including the removed branch and the two new tests (they do not claim tests for every step).
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
