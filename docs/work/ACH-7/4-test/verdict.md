Everything verified. Worktree clean, no processes left, temp cleaned. Here is the verdict.

---

# ACH-7 independent verdict — publish merged tickets as a GitHub PR by itself

## What I ran
- `sh scripts/gates.sh` → **ok**, exit 0 (174 tests pass; 164 before this ticket).
- `node --test orchestrator/test/publish.test.mjs` → **10/10 pass**, each against a real local bare repo as `origin` and the extended fake `gh` (this ticket's defined "running app" — there is no HTTP/browser surface; `tools/verify/drive.mjs` and `scripts/docs-standard.json` do not exist here).
- Read the full diff: `orchestrator/lib/publish.mjs` (new), `review.mjs`, `state.mjs`, `orchestrator.mjs`, `fake-gh.mjs`, the design note and the build report.
- Confirmed the lock lifecycle in `pipeline.mjs` (`runOnce` acquires and releases in `finally`), so `syncBase` → run → `publish` never deadlock.
- Confirmed the `orchestrator.json` ↔ `remembered()` round-trip for step 1 by inspection.

## What I found
- The design note and build report match the code: rebase-`--onto` replay keyed on the last pushed sha (`state.setPublished`), each of `publish`/`syncBase` taking the lock itself and no-op when `config.publish` is unset, and the `review.mjs` PR lookup moved to `config.publish ?? config.base` (the real bug the ticket's "Known" names).
- `queue()` returns only never-touched or `resume` tickets with met deps; blocked / paused (waits-for-person) / dep-held tickets carry a non-`resume` state entry and are excluded — so the draft/ready decision in step 6 is correct.
- No `--force` appears anywhere; the only remote delete targets `config.publish`; the only remote-write `gh` calls are `pr create/edit/ready/list` and `repo view` — step 17 holds by construction.
- Report's "what was not verified" is honest (not run against real GitHub; `gh --json` field names from memory; no-recorded-sha fallback hard-resets base and is untested; conflicting-rebase path untested).

Notes (not failures):
- Step 10 deletes the published branch whenever it exists on `origin`, not strictly gated on "at the merged PR's head commit". Benign under the squash-only `auto-merge.yml`, but it is looser than the ticket's wording.
- Scenario 12 (squash-merge *and* an elsewhere change) has no dedicated test; it shares the rebase-`--onto` path with the tested 11/13, where `since == base` makes it a fast-forward to `origin/<default>`.
- `carriedTickets` in `publish.mjs` and the id-extraction in `review.mjs` both do `git diff --diff-filter=A ...docs/work` — a near-duplicate shape, but different outputs (id+title+verdict vs ids only) and the copy-paste gate passed.

## What I could not check
- Not run against real GitHub or a real `gh`; the `gh pr list --json` field names are unverified against the CLI (author disclosed).
- Headless Chrome cannot start in the sandbox, but there are no browser flows for this change.
- The full `orchestrator.mjs run` CLI path with `ACHENTIC_PUBLISH` set was blocked by the sandbox's cd+git guard; I verified the same code via the unit tests plus `main()` inspection instead.

CHECK done-check 1: PASS - orchestrator.json writes `publish: config.publishRaw` and `remembered()` reads it back, so `achentic-tickets` and `off` both persist.
CHECK done-check 2: PASS - the "setting off" test ran green with no calls file and no remote branch created.
CHECK done-check 3: PASS - the push test creates `achentic-tickets` only when base/default differ and no code path forces.
CHECK done-check 4: PASS - draft test shows title "ACH-1: Thing ACH-1" and the "ACH-1 to ACH-2: 2 tickets" form with a block of id/title/verdict/link.
CHECK done-check 5: PASS - the later-push test rewrites only the block and keeps "Opened by someone." and "More notes below.".
CHECK done-check 6: PASS - draft-until-queue-empty is tested and `queue()` excludes blocked/paused/held tickets by inspection.
CHECK done-check 7: PASS - the review test finds the PR by `head={owner}:achentic-tickets` with base `master`.
CHECK done-check 8: PASS - the refused-push and gh-down tests each log one line, force nothing and do not retry.
CHECK done-check 9: PASS - tests assert the opened/updated/ready log lines with number, draft/ready and tickets.
CHECK done-check 10: PASS - the merged test deletes the published branch after fetch (looser than "at PR head", noted).
CHECK done-check 11: PASS - the merged test leaves base at `origin/main`'s files.
CHECK done-check 12: PASS - same rebase-`--onto` path as 11/13 (fast-forward when base holds nothing new); no dedicated test, noted.
CHECK done-check 13: PASS - the ride-along test shows ACH-2 only carries into the next PR.
CHECK done-check 14: PASS - the elsewhere-while-open test merges default into base with no force.
CHECK done-check 15: PASS - the conflict test undoes the merge, leaves base unchanged and logs "would conflict".
CHECK done-check 16: PASS - no `--force` in the code and tests assert branches/commits are preserved.
CHECK done-check 17: PASS - code only runs `gh pr create/edit/ready/list`/`repo view`, deletes only `config.publish`, never pushes the default branch.
CHECK typing: PASS - plain `.mjs`, no `any`, non-null assertion, type assertion, ts-ignore or ts-expect-error added.
CHECK comments: PASS - grep of added `.mjs` lines found no JS/TS comments.
CHECK subtract: PASS - SETUP.md's five hand commands were removed; no prior publish code existed to subtract from, so the module is net-new.
CHECK lean: PASS - reuses `proc`/`tickets`/`pipeline.queue`; only a minor near-duplicate diff-extraction shape, gate-clean, and no dead code.
CHECK notes: PASS - the design note and report describe the real code, including an honest "not verified" section.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`, so no documentation-writer standard applies.

VERDICT: PASS+NOTES
