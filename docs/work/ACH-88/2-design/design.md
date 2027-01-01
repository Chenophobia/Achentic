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
- `lib/memory.mjs`: one watch per run process. A program is an agent's if the agent is its parent or macOS holds the agent
  responsible for it, with its family by `withFamily`, members known by lasting id (number and start time on Linux).
- One command: programs linked by session, process group or starter id (a union kept across looks). The starter id alone is
  lost (id 1) when a program finishes starting after its starter ended, so `set -m` jobs need the session.
- A shell gone before the first look leaves no parent. Rejected: environment setting (hidden for system programs, lost by
  `env -i`; failed twice), folder (forbidden). Chosen: the launcher starts the
  agent with `responsibility_spawnattrs_setdisclaim` (same process number), the kernel then hands it down for good.
- Over the limit: look again, log and write the note, freeze (SIGSTOP), look again, SIGKILL. No grace: 300 MB/s.
- The agent itself is never a candidate, nothing is picked by name or folder; each helper gets each note once (`agent_id`).
- Shown command: program, flags, file names; every other word is `…`. A list of key shapes failed twice, so the rule now
  names what may be shown, not what may not.
## Removed or simplified
No older code to remove: the watch reuses `withFamily`, `holdsKey`, the plugin. Its own environment-setting lookup is gone.

## Files
`lib/memory.mjs`, `lib/memory-hook.mjs`, `worker-plugin/hooks/hooks.json`, `lib/agents.mjs`, `orchestrator.mjs`,
`test/memory.test.mjs`, `test/fake-claude.mjs`, `mission-control/lib/data.mjs` (phase words), READMEs, SETUP.md, docs.

## Risks
- macOS now judges `claude` by its own privacy permissions; the function is Apple's private one (failing it only misses).
- Linux: a command whose shell has gone is not watched. A subreaper was left out: it leaves zombies and is untested here.
- Without `/usr/bin/python3`: nothing ended, one log line. The hook text reaching a real Claude cannot be run here.
