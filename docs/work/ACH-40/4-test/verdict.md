All checks done. No stray processes (no matches). The ACH-42 commit on this branch only files a ticket (`tickets/ready/ACH-42.md`) — it's the base the ACH-40 clone sat on, not ACH-40's code.

---

# Independent verdict — ACH-40

## What I ran
- `sh scripts/gates.sh` → `gates: ok` (425 tests pass, biome/knip/no-comments/docs all green).
- `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` → **425 pass, 0 fail**.
- Project check: I could not run `node tools/verify/drive.mjs all` myself (needs a browser the sandbox blocks). Read the orchestrator's run in `.verify-evidence/orchestrator-check.txt` → **`drive: 43 flow(s) passed`, exit 0**. (That check exercises the UI template, not this ticket's orchestrator logic.)
- Read the design note, build report, the full diff of `72ee1fc`, `pipeline.mjs`, `agents.mjs`, `state.mjs`, `checklist.mjs`, `data.mjs`, and the test harness/stub.

## What I found
This is an orchestrator-only change; its done-checks are behavioural and are proved through the stand-in-agent harness the ticket prescribes, which I ran.

- **Continuation path is sound.** `attemptOnce` records the first build, then `hasCommit()` gates the rest. On no commit it resumes the **same session** (`build(..., { session, continuing: true })` → `claude({ resume: session })`) once with the exported `NO_COMMIT_MESSAGE`, records it as `builder-continued` at the **same attempt number**, and only runs gates/check/verifier once a commit exists. A second no-commit returns `retry(NO_COMMIT_MESSAGE)`, so the next try's finding carries that message, not "Commit the work." The tests genuinely drive this: `setup([{}, GOOD, PASS])` ends in `review` with `attempts == 1` and the second call's prompt = `NO_COMMIT_MESSAGE`; the never-commits case blocks after 3 attempts with that reason.
- **Cost (done-check 7).** The continued run is recorded via `recordRun` with `costUsd`; every aggregation (`checklist.mjs:85`, `data.mjs` day total, `status.sh:43`) sums over all roles with no filter, so `builder-continued` is counted in the ticket cost and the day's total. A usage limit in the continued run hits the same `LIMIT.test` → `pause()` as any build.
- **Subtract before add holds.** The old no-commit branch in `inspect()` was deleted (now unreachable, since `attemptOnce` guarantees a commit before `inspect()` runs); the `AbortController`/`watchRequests` block was extracted into `runBuild()` and reused for both build calls instead of being duplicated. No near-duplicate: `hasCommit()` centralises the `rev-list` check in one place.
- **Notes match code.** Design note and report describe exactly what the code does, including the step-2 finding (no CLI flag refuses background work; `BUILDER_TOOLS` already omits the subagent tool yet incidents show it still happens; disallowing it would break `/pstack:poteto-mode`).

## What I could not check
- **Done-check 2's live test.** A real `claude -p` cannot run in this sandbox (`Not logged in`, by design). I confirmed the reasoning from the code and `--help` semantics, but did not watch a real session fail to background a helper. The report is honest that steps 1/3/4 carry the ticket.
- **Done-check 6 on a live page.** I confirmed the two log lines are emitted by `notify()` with the exact wording, and that no mission-control file changed (so the page renders them like every other live-log line); I did not open the page.

## Note for the merger
The branch carries a second commit, `7d0cdf3` (ACH-42), which only adds `tickets/ready/ACH-42.md`. It is the base this clone sat on, not ACH-40's work, and is harmless — but a squash of this branch would include that ticket file. Worth knowing when the PR lands.

```
CHECK done-check 1: PASS - agents.test.mjs reads buildPrompt and verdictPrompt and both assert the four run-ends phrases; suite green.
CHECK done-check 2: N/A - the live claude -p tool-gating test cannot run in this sandbox (Not logged in); the report documents no refusing flag exists and steps 1/3/4 carry it.
CHECK done-check 3: PASS - test shows a no-commit build is resumed once in the same session with NO_COMMIT_MESSAGE, reaching review at attempts==1 with 3 calls.
CHECK done-check 4: PASS - the never-commits test blocks after 3 attempts with NO_COMMIT_MESSAGE as the reason and not "Commit the work.".
CHECK done-check 5: PASS - the changed-files-but-no-commit test reaches review at attempts==1 exactly like the empty-build case.
CHECK done-check 6: PASS - attemptOnce calls notify with the exact "ended without a commit, continued once" and "no commit after being continued, sent back" lines, and no mission-control code changed.
CHECK done-check 7: PASS - the continued run is recorded with its costUsd and every cost sum adds all roles; a limit in it returns pause() like any build.
CHECK typing: PASS - plain .mjs only, no any, non-null assertion, type assertion, or ts-ignore added.
CHECK comments: PASS - no comment added to any JS/TS file in the diff.
CHECK subtract: PASS - the dead no-commit branch in inspect() was deleted and the AbortController/watch block was extracted into runBuild() and shared, not duplicated.
CHECK lean: PASS - hasCommit() holds the rev-list check in one place, no near-duplicate, and the removed inspect branch is now unreachable.
CHECK notes: PASS - the design note and report describe the session resume, continuing flag, NO_COMMIT_MESSAGE, inspect removal and step-2 findings accurately.
CHECK docs: N/A - the repository has no scripts/docs-standard.json, so no documentation-writer pass applies.
```

VERDICT: PASS+NOTES
