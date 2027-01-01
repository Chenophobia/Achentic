# ACH-88 report

## What changed and why
The run now ends an agent's command above the memory limit and tells the agent, so one runaway cannot take the machine.
After the FAIL: orphaned background scripts are watched and the shown command leaves out every possible key. Tests:
`orchestrator/test/memory.test.mjs`. Removed or simplified: the key pattern list and the separate "is it marked" request.

## Checklist
1. `commandsOf` and `familyOf` in `orchestrator/lib/memory.mjs`, started per agent in `agents.mjs`: each command with its family, orphans included. Gap: see "Not covered" below.
2. `createWatch` looks every 2 s and `end` kills the whole command; `ACHENTIC_COMMAND_MEMORY_GB` (4) read in `orchestrator.mjs`; first test, limit 0.2 GB, ended in under 10 s.
3. Physical footprint in the `/usr/bin/python3` reader; test "memory the machine has moved out" (`held.py`): 207 MB measured for a program mostly moved out.
4. `guardMemory` writes the note, `lib/memory-hook.mjs` hands it over through `worker-plugin/hooks/hooks.json`, each helper once; in the first test a stand-in agent reads it.
5. Nothing counts or pauses on it; first test: second kill with the same words, ticket `review` after 1 try.
6. Candidates are only programs traced to an agent, by parent, group or its own mark; first test (bystander, second project) and "an orphan is the agent's only by what it was started with".
7. The agent's own process is excluded, members are known by number and start time; run, mission control and previews are not below an agent. No test names the last two.
8. One `memory` line per ended command in the ticket's log and `orchestrator.log` (`guardMemory`), words from `shownCommand`; tested with the verdict's key forms.
9. `look` in `createWatch` ends nothing and reports once per run, in `orchestrator.log`; test "when the memory cannot be read".
10. One long-lived reader per run; measured 0.53% of one processor, 6 agents, 90 s, 220 programs; test "six agents at work are read with one look".

## Beyond the checklist
- A Linux reader (`linuxReader`, `VmRSS` plus `VmSwap`), as the tests run on Linux at GitHub.
- The shown command keeps only program, flags and file names, with or without a key; the agent reads the same.
- `mission-control/lib/data.mjs`: words inside a quoted command no longer move a ticket to another phase.
- Docs: `orchestrator/README.md`, `setup/SETUP.md`, `docs/05-unverified.md`.

## Proof and gate failures
Before the background fix 3 tests failed (`e4ce0be`). Real run of `sh round.sh &` at 0.3 GB: ended at 510 MB; before the fix never.
Largest normal commands: 12 test files 2555 MB, browser check ≤ 946 MB, example and template gates ≤ 234 MB, `npm ci` 310 MB.
`gates.sh quick` ok, 129 covering tests pass. `drive.mjs all` 41/41 predates the background fix, which changed no screen.
Gate failures: none. One test expected the old shown command and was corrected. This report lacked the checklist answers; added.

## Not verified, and what is not covered
- **Not covered (line 1):** a background command made only of macOS system programs whose shell has exited (`{ head …; } | grep x &`).
- A key shaped like a flag or a file name would be shown. No run at 4 GB, no full test round's peak.
- The memory tests have not run on Linux; an orphan adopted by a parent other than process 1 there would be missed.
- Whether a real Claude reads the hook text (no network here). To check outside the sandbox:
  `node --input-type=module -e 'import {ask} from "./orchestrator/lib/agents.mjs"; console.log((await ask({claudeBin:"claude",repo:process.cwd(),commandMemoryGb:1,log:console.log},{prompt:"Run once: node -e \"const a=[];setInterval(()=>a.push(Buffer.alloc(3e7,1)),100)\" then repeat all you were told about how it ended",model:"haiku",effort:"low",mode:"default",tools:["Bash(node *)"],timeoutMs:120000,maxUsd:1})).text)'`
