# ACH-17 design

## Found
`orchestrator/lib/pipeline.mjs`'s `LIMIT` regex is tested only against the builder (`attemptOnce`) and the documentation writer (`writeDocs`); both turn a limit failure into `pause` instead of `block`. `verdict()` (the verifier) and `arena.mjs`'s `routed()`/`round()`/`judged()` (router, researchers, critics, judge) all treat any failed call the same as a real failure: `verdict` always `block`s; the arena ones silently degrade (skip the arena, "no decision", fast-path) and never pause. `work()`'s resume path always restarts a fresh attempt (rebuilding), which is right for a builder/docs pause but wrong for a verifier pause: the ticket's own incident log shows the build, gates and check had already passed when the verifier hit the limit, so re-running them is wasted attempts and (per the ticket) must not happen.

## Shapes considered
1. Give the verifier its own pause path but still resume through a fresh `attemptOnce` (rebuild every time). Rejected: contradicts "the builder does not run again".
2. A generic "paused mid-attempt, resume at step N" cursor through the whole `checks` list. Rejected: more machinery than the one case that needs it; only the step after the verifier (none) would ever benefit.
3. Store the HEAD commit at the moment the verifier paused; on resume, if HEAD is unchanged, re-run only the verifier at the same attempt number, else re-run gates/check first. Chosen: matches the ticket's wording exactly and reuses the existing `pause`/`resume`/`notBefore` machinery from ACH-10 untouched.

## Removed or simplified
Extracted the attempt/check-running loop shared by a fresh attempt and a resumed verifier-only attempt into one `runChecks` helper, instead of writing the loop twice. Moved the `LIMIT` regex out of `pipeline.mjs` into `limits.mjs` (which already owns limit-message parsing) so `arena.mjs` can reuse the same pattern instead of a second copy.

## Files touched
`orchestrator/lib/limits.mjs` (export `LIMIT`), `orchestrator/lib/pipeline.mjs` (`verdict` pauses on limit and records HEAD; `runChecks`/`reverify`; `work`'s resume branch; `earlier`/`settle` carry a `verifying` field), `orchestrator/lib/arena.mjs` (`routed`/`judged` return a pause signal; `arena` checks every round for it), `orchestrator/test/unattended.test.mjs` and a new `orchestrator/test/arena.test.mjs` case.

## Risks
Mission control and the daily-cap/`waiting.json` machinery key off the existing `status: "resume"` field, so no change there; confirmed by reading `mission-control/lib/data.mjs` (`resume` → `"paused"`, excluded from `needsDecision`). The arena pause resumes by re-running the whole arena rather than resuming mid-round, since nothing in the ticket asks for that granularity and the builder's session is untouched either way.
