# ACH-68 design: a level for every role

## Found
- Every agent starts in one place, `claude()` in `orchestrator/lib/agents.mjs`; all four run records are built with its `measured()`.
- The machine's `CLAUDE_CODE_EFFORT_LEVEL` is inherited by every agent. It wins over everything, so it must be overwritten per agent.
- Claude settings files can carry an `env` block that replaces inherited variables. Passing `--settings` with our own `env` closes that.
- Mission control has no page where a ticket is written. ACH-8 removed it; a server test and a browser flow assert it stays gone.
- Documentation names `claude-haiku-5-5` as the newest Haiku.

## Shapes considered
1. `--effort` per agent. Loses to the inherited variable and, by the documentation, may not reach a helper on another model.
2. An `effort:` line in each role and lens file. Covers two roles only and adds a second place to look.
3. One table of role to level beside the model names; the launcher sets the variable for the process and in `--settings`. Chosen:
   one mechanism, wins over settings, reaches helpers because they run in the same process.

## Chosen
- `EFFORT_DEFAULTS` in `lib/models.mjs`: builder medium, verifier medium, docs medium, arena medium, judge xhigh, router low.
- Machine override per role: `ACHENTIC_<ROLE>_EFFORT`. No fallback chains. A bad value ends `run` and `waits` at the start.
- Ticket line `Effort:` read like the other header lines. It wins for every role but the documentation writer. A bad word blocks the ticket before any agent.
- `measured()` carries `effort`, so every record gets it without touching four call sites.

## Removed or simplified
- The sandbox-only branch of `settingsArgs`: `--settings` is now always passed, one path instead of two.
- The one-level-for-all machine setting stops mattering; `status.sh` says it can be taken out.

## Files
lib/models.mjs, lib/agents.mjs, lib/pipeline.mjs, lib/arena.mjs, lib/docs.mjs, lib/waits.mjs, orchestrator.mjs, sensors/lib/tickets.mjs,
setup/status.sh, mission-control (data.mjs, index.html, demo home), both ticket templates, orchestrator/README.md, setup/SETUP.md, tests.

## Not doing
- No ticket-writing page: rebuilding what ACH-8 removed is a new write path, and the tests forbid it. Reported instead.

## Risks
- The settings precedence is the program's, not ours. Prove it against the installed program with a local stand-in for the service.
- `CLAUDE.md` still describes the old machine setting; tickets may not edit it.
