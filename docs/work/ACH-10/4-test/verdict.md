All 22 orchestrator tests pass, no background jobs, I started no servers. Here is the verdict.

---

## Independent verification — ACH-10

### What I ran
- `sh scripts/gates.sh` → `gates: ok`, 187 tests pass, 0 fail (165 → 187, +22).
- `node --test orchestrator/test/limits.test.mjs orchestrator/test/unattended.test.mjs` → 22 pass.
- Read the full diff of `limits.mjs`, `state.mjs`, `pipeline.mjs`, both test files, `orchestrator/README.md`, plus the design note and build report.
- `tools/verify/drive.mjs` does not exist and there is no `.verify-evidence/orchestrator-drive.txt`; this ticket is the orchestrator half with no browser surface. The ticket prescribes "All with the fake `claude` and a clock and a sleep the test controls," so the running-app check for each done-check is the orchestrator driven through `runAll`/`runOnce` with the fake builder, injected clock and injected `sleep` — which I ran.

### What I found
The change is sound and matches both notes. The fix injects one clock through `state.mjs` (`openState(dir, { now })`, production uses the real-clock default), adds `nextLimitReset` as its own tested module using only `Intl`, skips `countStart()` on a limit-paused continuation (`earlier()` returns non-undefined only for `status === "resume"`, set solely by `settle`'s pause branch, so other starts still count), and reworks `runAll` to sleep to the real `notBefore` or to next local midnight, writing/clearing `waiting.json` and clearing a stale one on entry. The `handleTogether` parallel path mirrors the single path. The old `sleep(pauseMs + 1000)` guess is gone, so `pauseMs` means one thing. `capReached` is extracted and reused in `preflight` and `runAll` — no near-duplicate, no dead code left.

Worked example verified in `limits.test.mjs`: 22:26 Lisbon → `2026-12-20T01:31:00.000Z`; the three other named messages and both sides of the six-hour boundary pass.

**One non-blocking note.** In `runAll`'s account-limit branch, `Date.parse(entry.notBefore ?? fallback)` would yield `NaN` if a resume ticket ever had no `notBefore` (fallback is a number, not an ISO string). This is unreachable today because `settle` always writes a defined `notBefore`, so no rerun proves a fault — it is a latent fragility in defensive code, not a defect.

### What I could not check
No run against a real builder or a real multi-hour wait; the test clock and fake `claude` stand in, as the ticket allows. The DST-hour zone-offset edge the author flagged is not in any named message. No `scripts/docs-standard.json`, so no separate documentation pass to review; `orchestrator/README.md` is self-doc and is accurate (cap note, reset-time fallback, `waiting.json`, both wait kinds bounded by `MAX_PAUSES`).

CHECK done-check 1: PASS - a limit-paused continuation leaves `startedToday()` at 1 while a fresh start increments it, proven by the cap-of-2 test.
CHECK done-check 2: PASS - `nextLimitReset` returns one minute past the next occurrence in the named zone, 22:26 Lisbon → 01:31 next day and the other named messages all pass.
CHECK done-check 3: PASS - unparseable or over-six-hours messages return `undefined` and `settle` falls back to `now + pauseMs`, proven by the undefined and six-hour-boundary tests.
CHECK done-check 4: PASS - `run --all` with the cap reached and a ticket ready sleeps to next local midnight then builds, while `runOnce` without `--all` still returns `skipped` and ends.
CHECK done-check 5: PASS - `waiting.json` carries reason, since, until and tickets during both waits, is removed when the run goes on, and a stale one is cleared on `runAll` entry.
CHECK done-check 6: PASS - the test asserts `state.lock()` succeeds inside `sleep`; the wait runs between `runOnce` calls, outside the lock.
CHECK done-check 7: PASS - `maxPauses` bounds both the limit and cap waits and the run then ends, proven by the two "gives up ... and says so" tests.
CHECK done-check 8: PASS - the terminal result strings ("..., the waits are used up", "daily cap of N reached, ...") join into the `run:` line, and a non-cap skip still logs `skipped: <reason>`.
CHECK done-check 9: PASS - `settle` prefixes the notice with `Continues at <notBefore>.` and the test matches it in the log.
CHECK done-check 10: PASS - `settle`'s pause branch preserves `session: result.session` and `earlier()` feeds it back on continuation, unchanged by this diff and exercised by the resume test.
CHECK typing: PASS - the diff is plain `.mjs` and adds no `any`, non-null assertion, type assertion, or ts-ignore.
CHECK comments: PASS - no comment added to any JavaScript in the diff.
CHECK subtract: PASS - the flat `sleep(pauseMs + 1000)` guess was removed and `capReached` was extracted and reused instead of duplicated.
CHECK lean: PASS - new helpers are single-purpose, no near-duplicate of existing code, no code left dead or unneeded.
CHECK notes: PASS - the design note and build report describe what the code does, including the fallback, the cap wait, and the removed guess.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
