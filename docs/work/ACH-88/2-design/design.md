# ACH-88 design

## Found
- `run()` (proc.mjs) starts every agent detached and hands out its pid; `withFamily` follows ppid and process group.
- Every agent goes through `send()` (agents.mjs), with its own scratch folder and `--plugin-dir worker-plugin` hooks.
- Here `ps` and `top` are setuid and refused; `lsof` works (about 50 ms a look) and gives no memory.
- `proc_pid_rusage` through `/usr/bin/python3` gives the physical footprint (what `top` shows, moved-out pages included),
  without special rights: 1 ms CPU for the whole table of this user's programs. Linux has `VmRSS + VmSwap` in `/proc`.

## Shapes considered
1. `top -l 1` per look: as the ticket saw, right numbers, but a new process sampling everything each time. Too dear.
2. A Python process started per look: about 20 ms CPU each, about 1% at a 2 s look. Over the budget.
3. One long-lived Python reader, asked once every 2 s, only while an agent is at work. Chosen. Linux reads `/proc`.
- Telling the agent: writing into the command's output depends on Claude's internals; rewriting the command changes
  permission checks. Chosen: a note in the agent's scratch folder, handed over by a PostToolUse(Failure) hook.

## Chosen
- `lib/memory.mjs`: one watch per run process. A command is a child of an agent (or an orphan left in the agent's own
  process group) with its family by `withFamily`. Its members are remembered with their start time, so a reused
  number is never signalled and an orphan stays counted.
- Orphans never seen with their parent (found by review and verifier): any program whose environment holds the agent's
  note folder names its command; walk up to the orphaned top, never past a program that started before the agent or shows
  another environment. Rejected: session id (each Claude shell starts its own), folder (the ticket forbids it).
- Over the limit: look again, log and write the note, freeze (SIGSTOP), look again, SIGKILL. No grace: 300 MB/s.
- The agent itself and everything that is not below it is never a candidate: nothing is picked by name or folder.
- Every helper of an agent gets each note once (by `agent_id`), so the one that ran the command surely reads it.
- Shown command: program, flags, file names; every other word is `…`. A list of key shapes failed twice, so the rule now
  names what may be shown, not what may not.
- Setting `ACHENTIC_COMMAND_MEMORY_GB`, default 4.

## Removed or simplified
Nothing could go: no code watches memory per command today; the watch reuses `withFamily`, `holdsKey` and the worker plugin.

## Files
`lib/memory.mjs`, `lib/memory-hook.mjs`, `worker-plugin/hooks/hooks.json`, `lib/agents.mjs`, `orchestrator.mjs`,
`test/memory.test.mjs`, `test/fake-claude.mjs`, `mission-control/lib/data.mjs` (phase words), READMEs, SETUP.md, docs.

## Risks
- Open gap: a background command made only of macOS system programs, its shell gone within one look, is not watched.
- Needs `/usr/bin/python3` on macOS (comes with the command line tools git needs). Without it: nothing ended, one log line.
- The hook text reaching a real Claude cannot be run here (no network to the model).
