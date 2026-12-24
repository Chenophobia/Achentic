# ACH-56 design: a stop is a clean stop

## Found
- `run()` starts every command detached; nothing listens for SIGINT or SIGTERM, so agents outlive the run.
- A ticket in work has no record of its own, so a dead run leaves a branch that `taken()` blocks.
- Each agent, gate and check run already writes `[run pid, child pid]` into its scratch folder (`owners`).
  That is a ledger of a dead run's agents; `inUse()` today only keeps such a folder.
- `lsof` lists pid, parent, group and working folder of every process, and works in the sandbox.

## Shapes considered
1. Stop throws through the pipeline and each layer turns it into a pause. Touches every catch, and does nothing for SIGKILL.
2. Stop freezes the pipeline, ends the processes, then runs the same recovery the next run would run. CHOSEN.
   One path for stop and crash. `run()` never settles once halted, so no step can read a killed command as a failure.
3. A new ticket status `building`. Mission control and status would all have to learn it.

## Shape
- `state.json` gets `working[id]`: what a resume record needs (branch, finished tries, session, finding,
  verifying, arena plan), or `decision` while a merge or decision is under way. `setTicket`/`forgetTicket` clear it.
  It also gets `unchecked {before, head}` while a merge on this machine is being checked.
- `recover()`: end agents of dead runs, sweep scratch, then for each `working` entry: commit unfinished work
  (`keepWork`, as a pause does), leave the checkout, write `resume` (or file the decision again), log one line.
- Signal: halt (SIGTERM, 2 s, SIGKILL for each command and its descendants), drop this run's scratch folders,
  `recover()`, unlock, exit 0. A second signal kills, unlocks and exits. A 13 s timer is the backstop.

## Removed or simplified
- `pidsUnderDarwin`, `pidsUnderLinux`, `parseLsofCwd` and the second `lsof` in `parentOf` become one `processes()` table.
- `runOnce`'s own `sweepScratch` call moves into `recover()`.
- No second "pause" path: the stop writes the same record through the same `keepWork`.

## Files
`orchestrator/lib/{proc,scratch,state,pipeline,decisions}.mjs`, `orchestrator/orchestrator.mjs`,
`orchestrator/test/stop.test.mjs`, `orchestrator/test/fake-claude.mjs`, `orchestrator/README.md`, `docs/05-unverified.md`.

## Risks
- Ending the wrong process: dead-run agents must match the recorded pid or group AND the recorded checkout.
- A killed git leaves `index.lock`; it is removed only after the processes are ended.
- Signals wait while a synchronous git call runs; a hanging `git push` would delay the stop.
