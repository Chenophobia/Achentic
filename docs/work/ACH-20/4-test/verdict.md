Everything is clean — no leftover processes, all runs complete. Here is my verdict.

## Independent verification: ACH-20

### What I ran
- `sh scripts/gates.sh` → **green**, `gates: ok`, 286 tests pass / 0 fail. (The `add-delete failed … boom` lines are expected sensor-test logging inside passing tests.)
- The project's own check: read the orchestrator's out-of-sandbox run in `.verify-evidence/orchestrator-check.txt` → `node tools/verify/drive.mjs all` = **33 flows passed, exit 0**. (Headless Chrome can't start in the sandbox, so I relied on the recorded run as instructed.)
- `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 node --test orchestrator/test/publish.test.mjs` → **14 tests pass, 0 fail**, including the four new done-check tests. This is the "running app" these done-checks target (all specified against the fake-gh stand-in).
- Read the full diff, `doSync` in context, both work docs, the ticket.

### What I found
The fix is tight and matches its docs. In `doSync`, the destructive `git reset --hard origin/<default>` now runs only when there is no recorded push **and** `git diff --name-only origin/<default> <base>` is empty — so a base holding a locally-merged ticket the default branch lacks is left alone with one log line (`publish.mjs:139-142`). Branch deletion changed from "delete whenever it exists" to `rev-parse origin/<publish> === since` where `since` is the recorded push sha (`publish.mjs:143`), so a branch re-pushed after the merge survives. `--rebase-merges` was moved into the shared `levelBase` in `gh.mjs:27`, preserving merge-commit shape on the catch-up replay for both `publish.mjs` and `ship.mjs`.

I checked the destructive reset is fully guarded: it only reaches `levelBase` with `since === undefined` after the file-equality check passes, and `ship.mjs` always passes a real `since`, so no other call site can hit the reset path. The `handMerge` helper is genuinely distinct from `squashMerge` (it sets up the no-recorded-push shape), not a near-duplicate. The `levelBase` call was simplified to reuse the local `since` instead of a second `getPublished()` lookup. No JS comments, no `any`, no assertions or ts-ignore — the grep hits were all URL/log string literals and test names.

The round-2 merge-with-master note in the report accurately describes the `levelBase`/`ship.mjs` collision and resolution; the stale `squashMerge` sentence flagged in the prior round is corrected. Code matches both docs.

### What I could not check
- Done-check 3's "fails on today's code" I confirmed by diff/logic, not by rerunning old code (editing/reverting is forbidden here); the current test enforces the guard and the pre-fix reset would have dropped the un-pushed ACH-2 commit.
- Real `gh`/GitHub behaviour — only the fake-gh stand-in, as the done-check requires.
- Browser flows — deferred to the orchestrator's recorded `drive.mjs` run.

CHECK done-check 1: PASS - the new no-record-of-push test leaves `main` and the branch untouched, logs the "holds work … left alone" line, and the follow-on `publish()` opens a PR titled ACH-2.
CHECK done-check 2: PASS - the files-match test resets base to the merged sha and records the push, branch retained.
CHECK done-check 3: PASS - the diff shows `reset --hard` only runs when `since` is undefined and the file-diff is empty, so a differing base is never reset.
CHECK done-check 4: PASS - deletion is now gated on `rev-parse origin/<publish> === since`, and the re-pushed-branch test confirms the branch stays.
CHECK done-check 5: PASS - the self-merge-then-local-merge test keeps ACH-2 on base as the only added ticket and the next PR carries only ACH-2; clean-fail-leaves-alone is the still-green conflict test and `--rebase-merges` preserves the merge shape.
CHECK done-check 6: PASS - full suite 286 pass / 0 fail, existing tests unchanged.
CHECK typing: PASS - pure `.mjs`, no `any`, no non-null assertion, no type assertion, no ts-ignore/ts-expect-error added.
CHECK comments: PASS - no comment added to any JS; grep hits were string literals and test titles only.
CHECK subtract: PASS - the unconditional delete-then-reset block was replaced by one guarded block and the `levelBase` call reuses `since` instead of a second `getPublished()` call.
CHECK lean: PASS - `handMerge` is a distinct helper not a near-duplicate of `squashMerge`, and no code is left dead or unneeded.
CHECK notes: PASS - design note and build report (including the master-merge section) describe what the code does, and the previously-flagged stale sentence is fixed.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS
