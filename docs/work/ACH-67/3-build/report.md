# ACH-67 report

## What changed and why
- Mission control reads the memory of its own machine every 8 s and shows fine, tight or critical in the top strip.
  A press opens the figures, what uses the memory and the last 24 hours. No alert, no build held back.
- `lib/memory.mjs` (new), `/api/memory`, the chip and dialog, a README section, `memory` and `memory-real` flows.
- Below 360 px the strip now hides the "tickets running" line to make room for the chip.

## Removed or simplified
The two `sysctl` calls per reading became one.

## Proof
- `sh scripts/gates.sh`: ok, 794 tests, 0 failed. `drive.mjs all`: 64 runs passed.
- `memory.test.mjs`, 12 passed: the OS's judgement; figures from the tools; no judgement and a failing `ps`;
  parts add up; a build and its tickets; history survives a restart; view-only; one sampler, no waiting request;
  repeat and stop; 8 s + 5 s under 15 s; old reading loses its colour; no judgement and no reading on the page.
- Steps 5 and 6 switched off in turn (stale limit removed; a reading per request; no pause): each time its test failed.
- `memory` flow: fine, tight, critical, no judgement, no reading at 1440, 1100, 820 and 390, board and Overview.
  Step 2 and the agent count of step 3 are proved here, not in a unit test.
- Real machine (`memory-real`): page "fine", `sysctl` 1. In use 12.87 GiB, `vm_stat` 12.84 GiB (within 0.3% in two
  readings, 2% apart in a third). Moved to disk matches `vm.swapusage` (7844.81M). Sampler 0.45% and 0.66% of one core.
- Pictures: `.verify-evidence/memory-{fine,critical}-{390x844,820x1180,1440x900,...}-{board,details}.png`.
  The "before" is the same strip without the chip.

## Gate and check failures
1. `memory` at 1100: the chip's second line was cut. `#acts .btn` overrode its padding and line height was tight.
2. `memory` at 390: details 110 px too wide, from the page-wide `td{white-space:nowrap}`. Dialog cells now wrap.
3. Sent back: `private-names.test.mjs` failed on a made-up home folder in `memory.test.mjs`, now `/Users/agent`.
   My gate runs came before the file was tracked, and that test reads only tracked files.
4. Sent back, done-check 6: each reading ran a blocking `git config` per project for its title, and my test had no
   projects. The sampler now reads only the folders (`appFolders`) and the page names builds from its own titles.
   With a 1 s `git` the new test measured 3272 ms held, then passed. Over HTTP, six projects, slowest five:
   48 46 46 44 42 ms before, 20 4 3 3 3 ms after (readings off: 21 3 3 2 2). Sampler now 0.31% of one core.
5. A first sampler figure of 0.91% included starting Node; the flow now subtracts a zero-reading baseline.

## Not verified
- CPU is projected from 30 back-to-back readings, not watched for ten minutes, and leaves out serving requests.
- Tight and critical were never seen on the real machine, only from made-up readings.
- A real running build was not in the real reading; the build row is proved with a made-up process list.
- No real phone over the private network. The "No reading since" text was not checked at 375 or 320 px.
- Another operating system is covered by a unit test only.
- A laptop waking from sleep may show the old colour until the next reading, if the browser's clock paused.
- A hand-damaged history file holding `[null]` stops readings until removed. Mission control never writes one.
- If `sysctl` or `vm_stat` fails, the whole reading fails and the page says it has none.
