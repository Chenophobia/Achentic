# ACH-88 report
A run ends an agent's command above the memory limit and tells the agent, so one runaway cannot take the machine.

## Since the last verdict
Judged commit: `e18994a`. Also new since then: master merged (`dad90ed`), with `send()` in `agents.mjs` resolved to keep both sides.
- Line 1: programs one command left in several groups were counted apart. Now linked by starter id, session and group (`commandsOf`).
- `bash -c "set -m; … & …"`: macOS gives starter id 1 to a program that finishes starting after its starter ended; the session link covers it.
- Point 6: the README now says what one command is, and the one limit. Nothing else was changed for the verdict.

## Checklist
1. `commandsOf` in `orchestrator/lib/memory.mjs` with `asAgent`: every program macOS holds the agent responsible for, added up per command (shared session, group or starter). Tests: 6 background forms, four left-behind workers, `set -m` jobs.
2. `createWatch` looks every 2 s and `end` kills the whole command; `ACHENTIC_COMMAND_MEMORY_GB` (4); first test, limit 0.2 GB, ended in under 10 s.
3. Physical footprint in the `/usr/bin/python3` reader; test "memory the machine has moved out": 207 MB measured for a program mostly moved out.
4. `guardMemory` writes the note, `lib/memory-hook.mjs` hands it over, each helper once; a stand-in agent reads it in the first test.
5. Nothing counts or pauses on it; first test: second kill with the same words, ticket `review` after 1 try.
6. Candidates are only the agent's own programs; tests: bystander, second project, "lost its shell and its environment", two commands stay apart.
7. The agent's own process is excluded, members are known by lasting id; run, mission control and previews are not below an agent (not tested).
8. One `memory` line per ended command in the ticket's log and `orchestrator.log`, words from `shownCommand`; tested with the key forms.
9. `look` in `createWatch` ends nothing and reports once per run; test "when the memory cannot be read".
10. One long-lived reader per run: 0.42% of one processor, 6 agents, 90 s, 289 programs; test "six agents at work are read with one look".

## Beyond the checklist
A Linux reader; the launcher `asAgent`; shown commands keep only program, flags and file names; `mission-control/lib/data.mjs` ignores quoted
command words; docs in the README, SETUP and 05-unverified. Removed: the environment-setting lookup, the key pattern list, `familyOf`.

## Proof and gate failures
Both new process tests failed on `54ea697`. Real runs at 0.4 GB: four workers ended at 1.1 GB, `set -m` jobs at 0.5 GB, two separate commands left.
`gates.sh quick` ok; memory, private-names, data and 16 files using what changed pass (`ACHENTIC_HELPERS` unset, which this session inherits).
Largest normal commands: 12 test files 2555 MB, browser check ≤ 946 MB, example and template gates ≤ 234 MB, `npm ci` 310 MB.
`drive.mjs all` was not asked again: no screen changed. Earlier `tr` fixture was too slow under load; it now pipes zeros.

## Not verified, and what is not covered
- **One limit:** programs in sessions of their own are counted apart if macOS cannot tell they share a starter (see the README).
- **For the owner:** macOS now judges `claude` by its own privacy permissions. No real agent ran through the launcher, only `claude --version`.
- Not covered: programs macOS starts on request (`open`, `launchctl`); on Linux, commands whose shell has gone; keys shaped like a flag or file name.
- Not measured: 4 GB, the full test round's peak, Linux. Each project's run has its own reader, so cost grows with projects. Check of a real agent:
  `node --input-type=module -e 'import {ask} from "./orchestrator/lib/agents.mjs"; console.log((await ask({claudeBin:"claude",repo:process.cwd(),commandMemoryGb:1,log:console.log},{prompt:"Run once: node -e \"const a=[];setInterval(()=>a.push(Buffer.alloc(3e7,1)),100)\" then repeat all you were told about how it ended",model:"haiku",effort:"low",mode:"default",tools:["Bash(node *)"],timeoutMs:120000,maxUsd:1})).text)'`
