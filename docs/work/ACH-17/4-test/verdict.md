Everything checks out. Gates green (267/267), full suite green, all 33 orchestrator-drive flows pass in the orchestrator's evidence, and the code matches the notes. I started no servers; all commands completed synchronously.

## What I ran
- `sh scripts/gates.sh` → `gates: ok`, 267/267 tests pass.
- Full suite `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` → 267 pass, 0 fail.
- Read `.verify-evidence/orchestrator-drive.txt`: `drive: 33 flow(s) passed`, exit 0 (headless Chrome can't start in this sandbox, so I relied on the orchestrator's run as instructed).
- Read the diff, design note, build report, `docs/05-unverified.md`, and traced `verdict`/`work`/`reverify`/`settle`/`earlier` in `pipeline.mjs`, `routed`/`judged`/`arena` in `arena.mjs`, the `LIMIT` move in `limits.mjs`, and the `resume`→`"paused"` / `needsDecision` mapping in `mission-control/lib/data.mjs`.

## What I found
- The change is lean and subtractive: `LIMIT` moved out of `pipeline.mjs` into `limits.mjs` (one copy, reused by `arena.mjs`), and the attempt/check loop was pulled into one `runChecks` helper that both `attemptOnce` and `reverify` call — no duplicated loop. All callers of the reshaped `routed`/`judged` were updated; no dead code or stray old paths.
- The verifier pause records `verifying: HEAD`; on resume `reverify` runs only the verifier at the same attempt number, and reruns gates/check only when HEAD moved — matching done-check 2 exactly. Attempt counting (`attempt - 1` on pause, `attempt` on pass) is correct and re-pause stays idempotent (preserves `verifying`).
- The fake-claude → real-`ask` shape confirms `limited()` reads a string `error`, and `LIMIT` matches "session limit"; the non-limit case ("quota") correctly still blocks/degrades.
- The pause message embeds the raw limit text (`…resets 6:40am…`), so `settle`'s `nextLimitReset` parses it and sets `notBefore` — the "Continues at <ISO>" notice appears in the log. The arena pause carries no `verifying`, so it re-runs the whole arena on resume, as designed.
- Plain `.mjs`, no TS escape hatches and no JS comments added.

Minor note: a limit hit during the **critique** round is reported as `researcher (<name>)` (`arena.mjs:223`), not "critic". Behavior is correct (the ticket pauses); only the human-facing label is imprecise, and the test asserts the same string, so code and test agree.

## What I could not check
- Mission control's browser rendering of a paused ticket (headless Chrome blocked here) — covered by the orchestrator's passing `drive.mjs all` run and the `data.mjs` mapping I read.
- `waiting.json` and the daily-cap-exclusion for a verifier pause specifically rest on ACH-10 code this ticket does not touch (`settle`/`runAll`), reused unchanged; I verified the shared path and the `notBefore` computation but there is no new verifier-specific assertion for those two sub-facts.

CHECK done-check 1: PASS - the unattended test drives `runOnce` to a `paused` status (not `blocked`) with the "continues by itself" notice and a `Continues at` time.
CHECK done-check 2: PASS - resume re-verifies the same build with exactly one more `claude` call (no rebuild) and the saved attempt count stays 0 then 1.
CHECK done-check 3: PASS - the pause reuses `settle` unchanged so `notBefore` comes from the embedded reset text (seen in the log); daily-cap and `waiting.json` ride the same untouched ACH-10 path.
CHECK done-check 4: PASS - arena tests show the router, a researcher, a critic and the judge each pause the ticket on a limit message instead of degrading.
CHECK done-check 5: PASS - a non-limit verifier failure (`CRASH`) still blocks with `Verifier run failed:`.
CHECK done-check 6: PASS - `runAll` yields `["paused","merged","merged","idle"]` and the dependent ticket merges once the paused one does.
CHECK done-check 7: PASS - `data.mjs` maps `status:"resume"`→`"paused"` with `resumesAt`, excluded from `needsDecision`, and the run-state drive flows pass.
CHECK typing: PASS - plain `.mjs`, the diff adds no `any`, non-null assertion, type assertion, or ts-ignore/expect-error.
CHECK comments: PASS - the diff adds no comment to any JS file.
CHECK subtract: PASS - the duplicated `LIMIT` regex and the twice-written check loop were removed into `limits.mjs` and `runChecks` before the new paths were added.
CHECK lean: PASS - no near-duplicate code and no dead code; `reverify` is a reduced subset sharing `runChecks`, only the critic-round pause label is imprecise.
CHECK notes: PASS - the design note and build report describe the real behavior, including the reuse of `settle` and the arena-wide pause.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`, so no documentation-writer pass applies.

VERDICT: PASS+NOTES
