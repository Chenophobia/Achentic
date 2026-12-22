All checks are complete. Here is my verdict.

---

## Independent verdict — ACH-38 "Builders see the check"

### What I ran
- `sh scripts/gates.sh` → **ok**, 354/354 tests pass, exit 0.
- Full suite `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` → **354 pass, 0 fail**.
- The two new files alone (`finding.test.mjs`, `check-request.test.mjs`) → **13/13 pass**.
- Project check: I cannot run `node tools/verify/drive.mjs all` (browser blocked in sandbox). Read the orchestrator's out-of-sandbox run at `.verify-evidence/orchestrator-check.txt`: **42 flows PASS, exit 0**.
- Read the diff of every changed source file, both notes, and `docs/05-unverified.md`. Confirmed clean tree, branch `agent/ACH-38`, no process left running.

### What I found
- The ticket's declared done-check is a stand-in harness (`orchestrator/test/`, "no model calls"), not a browser flow. I verified each of steps 1–14 against those tests and the code they drive; this is the "running app" for an orchestrator change.
- **Part 1** (`finding()` in `proc.mjs`): leads with failing lines, blocks capped at 20 lines to the next `[name]`/`ok`/`not ok`, combined in order, 120-line cap with a left-out count, 60-line fallback, deduped 15-line summary tail. Used in all three sites — `command()`, `check()`, and `ship.mjs`'s `failureDetail()` — with the old `relevantLines`/`parseLogLine`/`tapBlock`/`TAP_FAIL`/`MARK` deleted. Genuine subtraction, no near-duplicate: the parser was moved into `proc.mjs`, not copied. `tail` is still used in both files, so no dead import.
- **Part 2** (`watchRequests`/`answerRequest` in `pipeline.mjs`): 300ms poll races `build()`; empty→full check, one `[A-Za-z0-9-]+` word→last-word replacement, anything else→`exit 2` refused; six answered, seventh refused; timeout and builder-end both abort via a new optional `AbortSignal` on `run()` reusing the existing process-group kill; post-build `check()` always runs after. The one-word substitution runs through `spawn` (no shell), so step 8 opens no command-injection path — sound.
- `agents.mjs` prompt note covers every item step 13 asks for (how to ask, result + screenshots location, limit of six, screen-ticket guidance, the wait shell line). `checkLine` was already imported.
- Notes match the code. No `any`, non-null assertion, type assertion, or `ts-ignore` added (all grep hits were string literals; files are `.mjs`). No code comments added.

Two honest caveats, neither a defect a rerun disproves:
1. The 120-line cap counts *picked source indices*, not rendered lines, so inserted job-header lines can push a real TAP finding a little past 120 (the `ship.test` bound of `<=130` absorbs this). Minor imprecision against step 2's wording.
2. Step 14's "its time is not counted as time the builder was idle" is only the two logged start/end lines plus an *inferred* reading of `reporter.mjs`; the report says so. The log lines themselves (with exit code) are tested and present.

### What I could not check
- The real browser check — ran only via the orchestrator's evidence file, not by me.
- Whether a real `claude -p` builder reads and runs the given shell line, and whether a real check script's grandchildren die with the process-group kill — untested beyond `sleep` stand-ins, as the report states.

CHECK done-check 1: PASS - `finding.test` shows the FAILED line and its five detail lines leading, no PASS line in the first six.
CHECK done-check 2: PASS - one test proves order across failures, another proves the 120-line cut with "(80 more failing line(s) left out)".
CHECK done-check 3: PASS - markers match case-insensitively and a `0 failed` summary is excluded; the 20-line block and flow-boundary stop are in `failureIndices`.
CHECK done-check 4: PASS - no-failure input falls back to the last 60 lines exactly.
CHECK done-check 5: PASS - the last 15 lines follow the failure part with no repeated line.
CHECK done-check 6: PASS - `finding()` is the single function used by `command()`, `check()` and `ship.mjs` `failureDetail()`, the latter covered by `ship.test`.
CHECK done-check 7: PASS - a mid-build request yields `check-result-1.txt` ending `exit 0` and the request file is removed.
CHECK done-check 8: PASS - empty runs the whole check, one word replaces the last word, "two words" is refused with `exit 2` and nothing run.
CHECK done-check 9: PASS - six answered, the seventh returns the limit message and `exit 2`.
CHECK done-check 10: PASS - a `sleep 5` check under a 300ms limit is ended and the result says "Timed out.".
CHECK done-check 11: PASS - builder-end aborts the running check (no `slow-check-finished` in its result) and the post-build check then runs it to completion.
CHECK done-check 12: PASS - no declared check produces no result file, and the watcher is wired only around the builder's `build()`, not the verifier.
CHECK done-check 13: PASS - the builder prompt note states how to ask, where result and screenshots appear, the limit of six, the screen-ticket rule, and the wait shell line.
CHECK done-check 14: PASS - start and end log lines with the exit code are asserted present; the "not counted as idle" clause is inferred from `reporter.mjs`, not demonstrated.
CHECK typing: PASS - no `any`, non-null assertion, type assertion or ts-ignore added; the files are plain `.mjs`.
CHECK comments: PASS - no `//` or `/*` comment added to any JavaScript changed here.
CHECK subtract: PASS - `relevantLines`, `parseLogLine`, `tapBlock`, `TAP_FAIL`, `MARK` and `LOG_LINE` were removed from `ship.mjs` and three truncation sites collapsed into one `finding()`.
CHECK lean: PASS - the parser was moved, not duplicated; `tail` stays in use so no dead import; no code left running that is no longer needed.
CHECK notes: PASS - the design note and build report describe the real `finding()`, the watcher, the `AbortSignal` kill path and the prompt change.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
