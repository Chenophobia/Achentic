# Design: ACH-38

## What I found
`tail()` (proc.mjs) and `relevantLines()` (ship.mjs, already picking failing lines out
of a GitHub Actions log but only used for pull-request checks) both truncate findings.
`check()`/`command()` in pipeline.mjs still use plain `tail(output, 60)`. The builder
runs once per attempt as a single blocking `claude -p` subprocess (`agents.mjs build()`
via `proc.mjs run()`); nothing else runs concurrently with it today. `.verify-evidence/`
is gitignored, already used for the post-build check's own output file.

## Shapes considered
- A fixed per-flow regex list for failure markers vs one tolerant regex (`FAIL`, `not
  ok`, `Error:`, `AssertionError`, `✖`) with a zero-count exclusion. Chose the tolerant
  regex: the check command is project-declared, so the marker set must stay generic.
- A second orchestrator process vs an async watcher loop that races `build()` inside the
  same Node process. Chose the watcher: no IPC, shares `config`/`state` directly.
- Cancelling an in-flight requested check when the builder ends: reuse the timeout kill
  path in `run()` via an optional `AbortSignal`, not a parallel kill mechanism.

## Files touched
`orchestrator/lib/proc.mjs` (finding(), run() signal), `orchestrator/lib/ship.mjs` (drop
relevantLines, use finding), `orchestrator/lib/pipeline.mjs` (finding(), the watcher),
`orchestrator/lib/agents.mjs` (builder prompt note), new `finding.test.mjs` and
`check-request.test.mjs`.

## Removed or simplified
`relevantLines`, `parseLogLine`, `tapBlock`, `TAP_FAIL`, `MARK`, `LOG_LINE` in ship.mjs
are deleted outright: `finding()` in proc.mjs replaces them, and the two-path logic
(±5 context window for a bare `Error` vs a TAP-only block) collapses into the ticket's
single rule, so `check()` and `failureDetail()` both shrink to one line each.

## Risks
- The zero-count exclusion is a regex heuristic; an unusual summary wording could still
  slip through as a false failure trigger.
- Killing a requested check on builder-end relies on the same process group as the
  timeout path; a check that re-execs into a new group would escape it, same limit the
  existing timeout kill already has.
