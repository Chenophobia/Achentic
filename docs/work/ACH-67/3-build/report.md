# ACH-67 report
## What changed and why
- Mission control reads the memory of its own machine every 8 s and shows fine, tight or critical in the top strip.
  A press opens the figures, what uses the memory and the last 24 hours. No alert, no build held back.
- `lib/memory.mjs` (new), `/api/memory`, the chip and dialog, a README section, `memory` and `memory-real` flows.
- Layout: up to 1400 px the roles have their own row; up to 1600 px the chip is dot and word only; below 360 px the
  "tickets running" line is hidden.
- Removed or simplified: this change's own `descendants()`; it now uses the orchestrator's `withFamily`.
## Proof
- `sh scripts/gates.sh` ok; `drive.mjs all`, 70 runs passed.
- `memory.test.mjs`, 15 passed. With the stale limit removed, a reading per request, no pause between readings, or
  titles looked up while reading, the matching test fails.
- `memory` flow: fine, tight, critical, no judgement, no reading at 1440, 1100, 820 and 390, board and Overview, and the
  details. No assertion checks the agent count in the details.
- Real machine (`memory-real`): page "fine", `sysctl` 1. Memory in use was 0.3% to 3% off `vm_stat` read just after.
  The sampler took under 0.7% of one core in each run.
- Looked at: the chip beside the Workers page at 390 and 1440 (`workers-{390,1440}-numbers.png`).
- Pictures: `.verify-evidence/memory-{fine,critical}-*-{board,details}.png`. "Before" is the strip without the chip.

## Gate and check failures
1. `memory` at 1100: the chip's second line was cut by `#acts .btn` styles. `memory` at 390: the details were too
   wide from `td{white-space:nowrap}`. Both fixed.
2. A made-up home folder in the test failed `private-names.test.mjs`, which reads only tracked files.
3. Done-check 6: each reading ran `git config` per project. It reads folders only now; the page names the builds.
4. Review: new comment lines in `flows.mjs` removed; the design note's claim about the agent count corrected.
5. Merge: `probe` could not be sent to `master`'s threads (now left out, with a test). `tablet` failed at 1180, 1366
   and 1440 with the Workers button beside the chip; fixed by the layout change above.
6. Review: a helper whose parent had ended was not counted for its build. Its test failed (3 of 7 MiB), then passed.
7. One `drive.mjs all` run: `workers-1100` saw a 400. The next run passed 70 of 70. The cause was not traced.

## Not verified
- CPU is projected from 30 back-to-back readings, not watched for ten minutes, and leaves out serving requests.
- Tight, critical and a real running build were never seen on the real machine, only from made-up readings.
- No real phone over the private network. The "No reading since" text was not checked at 375 or 320 px.
- Another operating system is covered by a unit test only.
- A laptop waking from sleep may show the old colour until the next reading, if the browser's clock paused.
- A helper that leaves its build's process groups and loses its parent is not counted for the build.
- A hand-damaged history file holding `[null]` stops readings until removed. Mission control never writes one.
- If `sysctl` or `vm_stat` fails, the whole reading fails and the page says it has none.
