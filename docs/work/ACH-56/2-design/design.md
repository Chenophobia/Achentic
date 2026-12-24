# ACH-56 design: a stop is a clean stop
## Found
- `run()` starts every command detached; nothing listens for SIGINT or SIGTERM, so agents outlive the run.
- A ticket in work has no record of its own, so a dead run leaves a branch that `taken()` blocks.
- Each agent, gate and check run already writes `[run pid, child pid]` into its scratch folder (`owners`).
  That is a ledger of a dead run's agents; `inUse()` today only keeps such a folder.
## Shapes considered
1. Stop throws through the pipeline and each layer turns it into a pause. Touches every catch, and does nothing for SIGKILL.
2. Stop freezes the pipeline, ends the processes, then runs the same recovery the next run would run. CHOSEN.
   One path for stop and crash. `run()` never settles once halted, so no step can read a killed command as a failure.
3. A new ticket status `building`. Mission control and status would all have to learn it.
## Shape
- `state.json` gets `working[id]`: what a resume record needs (branch, finished tries, session, finding,
  verifying, arena plan), or `decision` while a merge or decision is under way. `setTicket`/`forgetTicket` clear it,
  and `unchecked` (base and subject of a local merge) is set from before the merge until it passed or was aborted; only
  a merge commit with that subject on that base is ever undone.
- `git()`/`quietGit()` leave a `changing` file before a command that changes the main checkout, removed when the run next
  yields. `recover()` then puts a marked checkout back: end the git, abort rebase and merge, stash, switch to the base.
- `recover()`: end agents of dead runs, sweep scratch, then for each `working` entry: commit unfinished work
  (`keepWork`, as a pause does), leave the checkout, write `resume` (or file the decision again), log one line.
- Signal: halt (SIGTERM, 2 s, SIGKILL for each command and its descendants), `recover()`, unlock, exit 0.
  `git push`, `fetch` and `ls-remote` go through `run()` one at a time, so a stop ends them. The run works in a worker thread;
  the main thread listens and notes the descendants. A second signal, or 8 s
  (the ticket allows 10), ends the worker, SIGKILLs them, unlocks and exits 1.

## Removed or simplified
- `pidsUnderDarwin`, `pidsUnderLinux`, `parseLsofCwd` and the second `lsof` in `parentOf` become one `processes()` table.
- `runOnce`'s own `sweepScratch` call moves into `recover()`, which needs no `git worktree prune` of its own.
- One path for saving (`keepWork`, as at a pause) and one for scratch folders: a stopping run's own count as a dead run's.
## Files
`orchestrator/lib/{proc,scratch,state,pipeline,decisions,gh,ship,publish,tidy,alerts}.mjs`, `orchestrator/orchestrator.mjs`,
`orchestrator/test/{stop,ship}.test.mjs`, `orchestrator/test/fake-claude.mjs`, `orchestrator/README.md`, `docs/05-unverified.md`.

## Risks
- Ending the wrong process: dead-run agents must match the recorded pid or group AND the recorded checkout, or work in
  the scratch folder. Orphans in the main checkout are ended only by the run that started them (`working[id].run`).
- A run that dies on its own error drops its mark, so the next run blocks the ticket, as before this ticket. Kept, it
  would be continued again and again, with a paid agent each time and no daily-cap count, while the error lasts.
- A killed git leaves `index.lock`, removed only after the processes are ended. A fetch is now a point where a build can take the checkout: `isFree` is asked again after it, before any reset.
