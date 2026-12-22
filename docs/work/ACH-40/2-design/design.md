# ACH-40 design

## What I found
Builders and the reviewer are started by `agents.mjs` (`claude()`, `build()`, `judge()`) with
prompts from `buildPrompt`/`retryPrompt`/`verdictPrompt`. The known failure (a run ends waiting on
a background helper) leaves no commit; `pipeline.mjs`'s `inspect()` already detects that
(`rev-list --count` is `0`) and returns a generic retry, which counts as a whole new try and only
says "Commit the work." — which on ACH-35 attempt 2 produced the same failure again.

`claude --help`/`claude agents --help` list every flag; none refuses "background work"
specifically. `--allowedTools`/`--disallowedTools` gate whole tools, not a parameter like
run-in-background, and the builder's allowlist (`BUILDER_TOOLS`) already omits any subagent tool —
yet the logged incidents show builders dispatching background helpers anyway, so that omission
does not stop it, and blocking the tool outright would break the `/pstack:poteto-mode` playbook
the builder follows, which deliberately backgrounds helpers and expects the dispatcher to wait on
them. I tried a live `claude -p` call from this worktree's sandbox to check tool-gating for real;
it failed at `Not logged in`, because this sandbox denies reading `~/.claude/.credentials.json` by
design (`SECRET_FILES`), so no further live check is possible here. Steps 1, 3 and 4 carry it.

## Shapes considered
- Block the dispatch tool via `--disallowedTools`: rejected, breaks the intended work pattern.
- Keep "no commit" as a normal retry (today): rejected, burns a try repeating an ignored message.
- Resume the same session once, in the same attempt, with a specific message, falling back to the
  normal retry path only if that also fails: chosen, matches the done-check, reuses `--resume`.

## Files touched
`orchestrator/lib/agents.mjs`, `orchestrator/lib/pipeline.mjs`, `orchestrator/test/`.

## Risks
- The continuation reuses the builder's session; a limit/error there must still pause or block
  like any builder call, not retry forever.
- `inspect()`'s commit check must live in one place; `attemptOnce` now guarantees a commit exists
  before `inspect()` runs.

## Removed or simplified
Removed the "no commit" branch from `inspect()`: `attemptOnce` now guarantees a commit exists
before `inspect()` runs, so the branch duplicated a check already made.
