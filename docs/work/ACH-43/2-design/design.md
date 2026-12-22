# Design: ACH-43

## What I found

`build()` in `lib/agents.mjs` picks one of three prompt shapes: the first
message (`buildPrompt`, already carries `checkRequestNote(check)`), the
"continued once" message after a commit-less run (raw `NO_COMMIT_MESSAGE`),
and every other send-back (`retryPrompt(feedback)`, also raw). All seven
kinds in the ticket end up as `feedback` into `retryPrompt`, or as
`continuing: true` — fixing those two call sites covers every kind. Each
kind's text is already distinct at its source: `check()` in `pipeline.mjs`
is the only place labelling a failure `Check (...)`; `command()` (gates)
labels it `Gates (...)`; the rest never start that way.

## Shapes considered

1. Thread a `reason`/`kind` tag through `retry()`, `work()` and `state.json`.
   Rejected: it must survive the pause/resume round-trip through three files.
2. Detect "a failed check" by the message's existing `Check (` label, shared
   from `check.mjs`. Chosen: no new state, the same signal a reader would use.

## Files touched

`lib/check.mjs` (export the shared label), `lib/pipeline.mjs` (`check()` uses
it), `lib/agents.mjs` (`retryPrompt` takes `check`, prepends the fix-and-
reread sentence on a check failure, then `checkRequestNote`; the no-commit
prompt gets the same note). Tests in `check`, `unattended`, `parallel`, `ship`.

## Risks

Prefix matching on `Check (` is text-based; a future unrelated message
starting the same way would wrongly get the sentence — low risk, it is the
one literal `check()` already owned. `check !== undefined` guards every new
call site, so no check declared means none of this shows up.

## Removed or simplified

The `"Check ("` literal only `pipeline.mjs` had is now the one shared
constant, not duplicated now that `agents.mjs` needs it too.
