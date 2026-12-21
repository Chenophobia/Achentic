# Report

## What changed and why

ACH-25 made `portEnv` hand the real `claude` builder/verifier an empty `CLAUDE_CONFIG_DIR`, which answers
"Not logged in" and drops the resumable session mission control's Live view reads. Removed
`attemptClaudeHome` entirely, from `pipeline.mjs`'s `attemptConfig` and the matching branch in `proc.mjs`'s
`portEnv`: `CLAUDE_CONFIG_DIR` now reaches every agent process exactly as the orchestrator's own, free,
because `portEnv` already builds the agent's env from `{...process.env}`.

ACH-25's cleanup also reaped every process whose cwd was anywhere under the app repository in the
one-at-a-time path — another session's shell, a person's `git` command. `reapByCwd` (`proc.mjs`) gained
`before` (a pid snapshot) and `orphansOnly` (candidate's parent is process 1, via a new `parentOf`);
`handle` (`pipeline.mjs`) now snapshots `pidsUnder(repo)` right after `attemptConfig`, before anything for
the attempt starts, and passes both to `endAttempt`. The worktree path (`dropTree`) is untouched — it still
ends everything under the worktree, which belongs to one ticket.

## Removed or simplified

`attemptClaudeHome` and the folder it made are deleted outright, not kept behind a flag (see
`docs/work/ACH-31/2-design/design.md`, "Removed or simplified").

## How I proved it

- `sh scripts/gates.sh`: green (329 tests, up from 326 before this ticket).
- `orchestrator/test/proc.test.mjs`: a new test shows `portEnv` carries the orchestrator's own
  `CLAUDE_CONFIG_DIR` unchanged and sets none when there is none, with a stale `attemptClaudeHome`-shaped
  field still on the input object; checked to fail on the pre-change code (it would use the stale field
  instead). A new `reapByCwd` test spawns a pre-existing orphan, a live-parented child and a new orphan
  under one directory and shows only the new orphan is ended; checked to fail on the pre-change code
  (`reapByCwd` has neither `before` nor `orphansOnly`, so the file fails to import `parentOf`/`pidsSnapshot`
  at all).
- `orchestrator/test/orchestrator.test.mjs` and `orchestrator/test/parallel.test.mjs`: one pipeline test
  each (one-at-a-time and worktree) where the stand-in agent (`fake-claude.mjs`, extended to record
  `CLAUDE_CONFIG_DIR`/`ACHENTIC_HOME`/`ACHENTIC_MC_PORT`/`ACHENTIC_MC_HOST`) is run with a value set on
  `CLAUDE_CONFIG_DIR` beforehand; both assert all four and both fail on the pre-change code (the agent sees
  the throwaway claude folder instead).
- Confirmed each new/changed test fails without the change by stashing only `orchestrator/lib/pipeline.mjs`
  and `orchestrator/lib/proc.mjs` and rerunning: the two pipeline tests fail with the old throwaway path,
  and `proc.test.mjs` fails to even load.
- `orchestrator/README.md`: the environment section is now a short list, one line per variable and its
  reason, plus what the cleanup ends in each path and why the two paths differ.
- `docs/05-unverified.md`: ACH-25's entry gets a correction note with what was actually seen (the
  "Not logged in" failure), and a new dated entry below it records this ticket's own proof and gaps.

## Gate failures and how I resolved them

None from the gate script itself. One local snag while writing the `reapByCwd` orphan test: this sandbox's
own command layer returns `EPERM` for `ps` (and `pgrep`) even via `execFileSync`, which the ticket's own
`ACHENTIC_SANDBOX` tool allow-list (`orchestrator/lib/agents.mjs`) already hints at by listing `lsof` and
`pgrep` but never `ps`. Rewrote `parentOf`'s Darwin branch to use `lsof -a -p <pid> -d cwd -FpR` (its `R`
field is the parent pid) instead of `ps -o ppid=`, matching the binary `pidsUnderDarwin` already depends on;
confirmed it resolves correctly for a live process and a reparented orphan by hand before trusting the test.

## What I could not verify

No test here starts the real `claude` binary (`CLAUDE.md` forbids it); that the fix actually restores a
working sign-in is proved only by the original failing try on this machine on 2026-12-21 and will be proved
again by the first real orchestrator run after this merges. `parentOf`'s Linux branch
(`/proc/<pid>/status`'s `PPid:` field) is read, not run, here — the same standing caveat ACH-25 recorded for
`reapByCwd`'s Linux half; GitHub's checks run on `ubuntu-latest`, which has a real `/proc` and no such
sandbox restriction on process tools, so both `pidsUnderLinux` and `parentOf`'s Linux branch get exercised
for real there, the same way the rest of `reapByCwd` already was.
