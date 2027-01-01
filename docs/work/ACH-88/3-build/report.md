# ACH-88 report

## What changed and why
- `lib/memory.mjs`: one watch per run, every 2 s, over every command below each agent; above the limit the command and all it
  started is frozen and killed. Footprint from a long-lived `/usr/bin/python3` reader (macOS), `/proc` (Linux).
- `lib/memory-hook.mjs` + `hooks.json`: hands the agent the command, memory, limit and advice; each helper reads it once.
- `agents.mjs` starts and stops the watch; `ACHENTIC_COMMAND_MEMORY_GB` (4); docs in the README, SETUP and 05-unverified.
- `mission-control/lib/data.mjs`: words inside the quoted command no longer move a ticket to another phase.

## Removed or simplified
Nothing could go. Reused `withFamily`, `holdsKey`, the ticket log and the worker plugin instead of new copies.

## Proof (`orchestrator/test/memory.test.mjs` unless said)
- Review by a second agent: no way found to signal an unrelated program; four gaps, all fixed with a test that fails without
  the fix (background orphan, key forms, stop during a look, overlapping looks).
- Lines 1, 2, 4, 5, 6, 8: the real orchestrator with a stand-in agent; command ended in under 10 s with its `sleep`, same words
  the second time, ticket `review` after 1 try, both log lines; a bystander and a second project's run survive.
- 3: a program moved out (90 MB resident) measured at 207 MB; Linux `VmSwap` test. 7: reused number, agent above the limit.
- 8: key forms. 9: unreadable memory, said once. 10: six agents, one look.
- All need the new module, so they fail without the change. `data.test.mjs` case: phase 3 before the fix, 2 after.
- Real run, in the sandbox, limit 1 GB, ~300 MB/s: over 1 GB 13:34:40.618, ended 13:34:40.875, log:
  `001-thing: ended a command of the builder that used too much memory: \`…/node …/grow.mjs\` had taken 1.1 GB, the limit is 1.0 GB`
- Cost, six agents: 0.35 s CPU in 60 s on the final code (0.6% of one processor, start-up included); 0.38% over 120 s before.
- Largest normal commands: 12 test files 2555 MB; browser check ≤ 946 MB; example/template gates ≤ 234 MB; `npm ci` 310 MB.
- `sh scripts/gates.sh quick`: ok. Covering tests pass, incl. `private-names`; `drive.mjs all` 41/41.

## Gate failures
None. My own tests failed first on an inherited `ACHENTIC_AUTO_MERGE`, a wrong stand-in for a reused number, and Node not
having its memory moved out (the test program is now Python).
Two failing runs left six test programs running (the tests now end them, shown with a forced failure). The sandbox
refuses to signal them from a later command; if this try's cleanup leaves them: `kill 55739 56250 56521 56524 67377 67378`.

## Not verified
- That a real Claude reads the hook text after a killed command (no network here; the field exists in Claude 2.1.212). To check,
  outside the sandbox, from the repository root (expect the "Achentic ended a command" words):
  `node --input-type=module -e 'import {ask} from "./orchestrator/lib/agents.mjs"; console.log((await ask({claudeBin:"claude",repo:process.cwd(),commandMemoryGb:1,log:console.log},{prompt:"Run once: node -e \"const a=[];setInterval(()=>a.push(Buffer.alloc(3e7,1)),100)\" then repeat all you were told about how it ended",model:"haiku",effort:"low",mode:"default",tools:["Bash(node *)"],timeoutMs:120000,maxUsd:1})).text)'`
- A run at 4 GB; the full test round's peak (1.6 times headroom was measured on 12 files, not on all).
- Gaps: a macOS system program (`sh`, `grep`) orphaned within 2 s waits for the end of the agent; a key with no telling name
  or shape is shown; a `claudeBin` script not using `exec` would make Claude look like a command (the installed one is a binary).
