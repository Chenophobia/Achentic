# The place of a ticket that joined later is free as soon as it ends

Short name: Late places free
In one sentence: When a ticket that joined a run already going is finished, the next one starts at once, even while older tickets are still being built.
Change: fixed

## Goal
A run looks for new tickets every minute and starts them beside the ones it is already building. When such a later ticket ends first, its place has to be free for the next ticket right away. Today it stays taken until one of the older tickets ends, which can be hours.

## Done-check (must be able to pass or fail)
1. A run has two places and builds one slow ticket. Two more tickets are filed while it runs. The first of them starts, ends and merges while the slow one is still being built, and then the second one starts, also while the slow one is still being built.
2. The same holds when the later ticket does not merge but is blocked, paused, or left for the owner's review. After a pause for the account's limit nothing new starts, as before.
3. The later ticket counts in the run's summary at the end, once.
4. A ticket that joined later and passed merges while the older one is still being built. This works already; a test keeps it that way.
5. There are never more tickets in work than there are places, and no ticket is started twice.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The names and output of the tests for steps 1 to 5. The test for step 1 fails on the code as it was before.

## Known
- Reproduced on 2026-12-31 on the main branch after ACH-74, with the stand-in agents of `orchestrator/test/parallel.test.mjs`. The later ticket merged at once, but the third one did not start within 8 seconds, while the slow one was still building.
- Cause: the main loop of `fleetBuild` in `orchestrator/lib/pipeline.mjs` waits with `Promise.race([...pool.values(), checking])`. That list is made when the wait begins. A ticket that `watchQueue` or `watchMerging` adds during the wait is not in it, so its end is noticed only after an older ticket ends. Until then `pool` still holds it, and `roomLeft` counts it as a taken place.
- Tried and enough for step 1: the wait also ends when a ticket is added. `admitOne` resolves a promise after `pool.set`, and the loop makes a fresh one before each wait and adds it to the race. The loop already goes round again when the race gives no result. Four lines in all.
- Version 2.8.0 is worse: there such a ticket is not even merged until an older one ends. ACH-69 changed that, because each ticket now lands by itself.
- For the test: file the later tickets through the inbox with a short `poolPollMs`, and keep the slow builder waiting for a file that the test writes at the end (`built` and `release` in the same test file). Give `waitFor` a limit well below `buildTimeoutMs`. Otherwise the slow ticket runs into its own time limit, and the test passes for the wrong reason.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch this ticket is built on. Do not push.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-75`. Do not push.
