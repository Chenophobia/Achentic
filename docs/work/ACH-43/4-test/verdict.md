Verdict follows.

# Independent verdict — ACH-43

## What I ran
- `sh scripts/gates.sh` → **ok**, 447 tests pass (lint, typecheck, knip all green).
- `node --test orchestrator/test/check.test.mjs` → all new tests pass; I watched each send-back log line print the right label (`Check (…) exited 1`, `Gates (…) exited 1`, `verifier failed`, `Your run ended without a commit`).
- Project check: I cannot start headless Chrome in the sandbox, so I read the orchestrator's run in `.verify-evidence/orchestrator-check.txt` → `node tools/verify/drive.mjs all`, **43 flows passed, exit 0**.
- Read the diff, the design note, the build report, and the surrounding `agents.mjs` / `pipeline.mjs` / `check.mjs`.
- Grep confirmed the `Check (` literal exists in exactly one place now: `CHECK_FAILURE_LABEL = "Check"` in `check.mjs`, imported by both `pipeline.mjs` and `agents.mjs`.

## What I found
The change does what the ticket asks. `build()` resolves `checkLine(config)` once and threads it into all three prompt shapes. `retryPrompt` and the new `continuedPrompt` append `checkRequestNote(check)` — the same single source the first message uses — and `retryPrompt` prepends the fix-and-reread sentence only when the feedback starts with the shared `Check (` label. The seven send-back kinds are each covered by a test that asserts the shared note is present, and that the fix-it sentence appears only after a failed check (check.test, unattended.test, parallel.test, ship.test). The subtraction is real: the `Check (` literal `pipeline.mjs` owned became one shared constant rather than a second copy in `agents.mjs`.

The build report is honest about the one wrinkle: the PR-check send-back runs through the first-message path (the builder's session is already gone at `status: "review"`), so the note reaches the builder via `buildPrompt`, not `retryPrompt`; the test asserts that path carries the shared note and correctly omits the fix-it sentence. That matches ticket step 2, which scopes the fix-it sentence to the orchestrator's own failed check, not the PR's GitHub CI. Pre-existing session loss, not introduced here.

Prefix-matching on `Check (` is text-based (design note flags this); it is the one literal `check()` already owned, every other send-back starts with a distinct word, and `check !== undefined` guards every new call site. Sound for this repo.

## What I could not check
- The live request-check loop on a real browser run (sandbox blocks Chrome); I relied on the orchestrator's evidence file, which passed all 43 flows.
- The done-checks here are about the text the orchestrator sends a builder, not a visual screen; I verified them through the test suite printing the real send-back messages, which is how this repo's "running app" exposes them.

## Review checklist
CHECK done-check 1: PASS - tests for all seven send-back kinds (failed check, gates, reviewer FAIL, no-commit, base conflict, PR check, retry --keep note) each assert the same `checkRequestNote` text, and all pass.
CHECK done-check 2: PASS - the failed-check test shows the fix-and-reread sentence (with "a failing flow can be asked for by its name") before the finding, and the gates test shows it absent.
CHECK done-check 3: PASS - the no-check test shows a gates send-back carries neither the check-on-request text nor the fix-it sentence.
CHECK done-check 4: PASS - `buildPrompt` is unchanged and still receives the same `checkLine(config)` value, now via a local binding.
CHECK typing: PASS - plain `.mjs`, no `any`, non-null assertion, type assertion, or ts-ignore added.
CHECK comments: PASS - the diff adds no comment to any JS file.
CHECK subtract: PASS - the `"Check ("` literal that `pipeline.mjs` duplicated is now one shared `CHECK_FAILURE_LABEL`, imported by both files.
CHECK lean: PASS - the shared `checkRequestNote` is reused, not re-implemented; no code is left dead or unneeded.
CHECK notes: PASS - the design note and build report describe the code accurately, including the honest caveat about the PR-check first-message path.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS
