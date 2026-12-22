# Design

## Found

`portEnv` (orchestrator/lib/proc.mjs) sets `CLAUDE_CONFIG_DIR` to `config.attemptClaudeHome`, an empty
folder `attemptConfig` (pipeline.mjs) makes under `attempt-homes/<id>/claude`. Handed to the real `claude`
binary this answers "Not logged in", and drops the builder's plugins/settings and the session mission
control's Live view reads. `handle`'s `finally` calls `endAttempt` → `reapByCwd(local.repo, ...)` with no
filter: every pid whose cwd is under the whole app repo is SIGTERM'd/SIGKILL'd, including another session's
shell or a person's `git` command, because `local.repo` for the one-at-a-time path *is* the repo, not a
worktree.

## Shapes considered

1. Keep a throwaway `CLAUDE_CONFIG_DIR` but pre-seed it (copy `~/.claude/.credentials.json` in). Rejected:
   the ticket forbids touching secrets/credentials, and a copy still loses the resumable session.
2. Drop `attemptClaudeHome` entirely; let `CLAUDE_CONFIG_DIR` fall through from `process.env` like every
   other inherited variable `portEnv` doesn't touch. Chosen — `portEnv` already builds `env` from
   `{...process.env, ...}`, so once the attempt-only field is gone the real value (or nothing) reaches the
   agent for free; no new code needed for done-check 1.
3. For cleanup: give `reapByCwd` an orphan filter (`before` pid snapshot + "parent is pid 1") used only by
   the one-at-a-time path, worktree path keeps calling it unfiltered. Alternative (a separate function) was
   rejected — same walk, same log shape, one extra pair of filters reads clearer than a parallel copy.

## Files touched

`orchestrator/lib/proc.mjs`, `orchestrator/lib/pipeline.mjs`, `orchestrator/test/proc.test.mjs`,
`orchestrator/test/fake-claude.mjs`, `orchestrator/test/orchestrator.test.mjs`,
`orchestrator/test/parallel.test.mjs`, `orchestrator/README.md`, `docs/05-unverified.md`.

## Risks

- A real pid can be reused by the OS between the "before" snapshot and the end of a long attempt; the
  snapshot-based filter would then wrongly treat a pre-existing process as new. Rare, and the "parent is
  pid 1" check still has to agree before anything is ended.
- `parentOf` shells out to `lsof -FpR` on macOS per candidate pid (its `R` field is the parent pid, the
  same binary `pidsUnderDarwin` already depends on); `ps` works everywhere a real orchestrator runs but is
  blocked as a bare syscall in this build's own command sandbox, so the test and the implementation both
  use `lsof` instead. Fine at this scale (a handful of stray processes, not a hot loop).
- Linux's `/proc/<pid>/status` parse is read, not run, here (same caveat already recorded for `reapByCwd`'s
  Linux branch).

## Removed or simplified

`attemptClaudeHome` and the folder it made are deleted outright (`pipeline.mjs`'s `attemptConfig`, the
`CLAUDE_CONFIG_DIR` branch in `proc.mjs`'s `portEnv`) rather than kept behind a flag — nothing in the ticket
needs the old behaviour to stay reachable.
