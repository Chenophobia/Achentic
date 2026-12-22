# Build report: ACH-43

## What changed and why

Every message the orchestrator sends a builder after the first one now
carries the same check-on-request instructions as the first message, and a
failed check's send-back puts a fix-and-reread sentence first. Before this,
only `buildPrompt` carried `checkRequestNote`; the no-commit continuation and
every retry (`retryPrompt`, covering gates, check, verifier, base conflicts,
PR check failures and `--keep --note`) carried neither — the ACH-28 incident.

`build()` resolves `checkLine(config)` once and passes it to all three shapes.
`retryPrompt` and the new `continuedPrompt` append `checkRequestNote(check)`
when a check is declared, and `retryPrompt` prepends a fix-and-reread
sentence on a check failure, detected by the `Check (` label `check()`
already used — now `CHECK_FAILURE_LABEL`, shared from `check.mjs`.

## Removed or simplified

The `"Check ("` literal only `pipeline.mjs` had is now the one shared
`CHECK_FAILURE_LABEL` both files import, not two copies of it.

## How I proved it

- `sh scripts/gates.sh`: ok (447 tests pass, lint, typecheck, knip).
- One new test per kind named in the done-check: `check.test.mjs` (check,
  gates, verifier FAIL, no-commit, no check declared), `unattended.test.mjs`
  (`retry --keep`), `parallel.test.mjs` (base conflict), `ship.test.mjs` (PR
  check failure); each only needed a small `checkScript`/`.gitignore` option
  added to its own `setup()`.

## What I could not verify

- The live request-check loop is unchanged, not re-exercised beyond the suite.
- The PR-check case showed the orchestrator already loses the builder's
  session once a ticket reaches `status: "review"`, so that send-back uses
  the first-message path, not `retryPrompt`. The note still reaches the
  builder either way, so the done-check holds; that loss predates this
  ticket.
