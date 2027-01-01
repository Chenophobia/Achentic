# ACH-88 report

## What changed and why
- `lib/memory.mjs`: one watch per run, every 2 s, over every command below each agent; above the limit the command and all it
  started is frozen and killed. Footprint from a long-lived `/usr/bin/python3` reader (macOS), `/proc` (Linux).
- `lib/memory-hook.mjs` + `hooks.json` tell the agent; `ACHENTIC_COMMAND_MEMORY_GB` (4); README, SETUP, 05-unverified.
- After the FAIL: an orphaned command is found through any program under it that shows the agent's setting, so
  `sh round.sh &`, `cd x && program &` and `(cd x; program) &` are watched.
- After the FAIL: the logged command shows only program, flags and file names; all else is `…`. The agent reads the same.
- `mission-control/lib/data.mjs`: words inside the quoted command no longer move a ticket to another phase.

## Removed or simplified
The list of key patterns and the separate "is it marked" request are gone. `withFamily`, `holdsKey`, the log and plugin are reused.

## Proof (`orchestrator/test/memory.test.mjs` unless said)
- Before this fix (commit `e4ce0be`): 3 tests fail, naming `sh` script, list, group and `zsh` script, group, and `?key=`.
- Lines 1, 2, 4, 5, 6, 8: the real orchestrator with a stand-in agent, beside a second project's run and a bystander.
- Background: 8 forms in `sh` and `zsh`; real run of `sh round.sh &` at 0.3 GB ended at 510 MB, before 1500 MB, never ended.
- 3: a program moved out measured at 207 MB; Linux `VmSwap`. 7: reused number, agent above limit, nothing foreign above an orphan.
- 8: the verdict's seven lines and more. 9: unreadable memory, said once. 10: 0.53% of one processor, 6 agents, 90 s, 220 programs.
- Largest normal commands: 12 test files 2555 MB; browser check ≤ 946 MB; example/template gates ≤ 234 MB; `npm ci` 310 MB.
- `sh scripts/gates.sh quick` ok; 129 covering tests pass, incl. `private-names`. Second agent read the fix: no defect found.
- `drive.mjs all` 41/41 was before this fix; not asked again, no screen or mission-control code changed since.

## Gate failures
One test expected the old wording of the shown command; the expectation was corrected. An earlier try's failing tests left
programs running; the tests now end them and none is left.

## Not verified, and what is not covered
- **Not covered (done-check 1):** a background command made only of macOS system programs whose shell has exited, such as
  `{ head …; } | grep x &`, is not watched: macOS hides their settings, and each Claude shell has its own session. Measured
  in `sh` and `zsh`. Foreground commands and a shell still waiting are watched.
- A key that looks like a flag or a file name (ends `.sh`, `.txt`, …) would be shown.
- That a real Claude reads the hook text (no network here; the field exists in Claude 2.1.212). To check, outside the sandbox:
  `node --input-type=module -e 'import {ask} from "./orchestrator/lib/agents.mjs"; console.log((await ask({claudeBin:"claude",repo:process.cwd(),commandMemoryGb:1,log:console.log},{prompt:"Run once: node -e \"const a=[];setInterval(()=>a.push(Buffer.alloc(3e7,1)),100)\" then repeat all you were told about how it ended",model:"haiku",effort:"low",mode:"default",tools:["Bash(node *)"],timeoutMs:120000,maxUsd:1})).text)'`
- A run at 4 GB; the full test round's peak.
