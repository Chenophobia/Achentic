# ACH-57 design

## Found
- `state.log` appends to a file and throws when it cannot. `stop()` logs before `halt()`, so the throw skips it.
- The main thread has no `error` listener on the worker: an uncaught worker error crashes the process at once, agents alive.
- `halt()` only knows live process groups. Orphans are found later by `recover()`, which needs the state folder.
- Nothing ends leftovers between two tries. `endAttempt` sees the checkout only, never the agent's TMPDIR.
- `lsof` keeps the resolved path of a deleted folder; `realpath` cannot resolve it any more. Resolve it up front.
- The keeper counts `resume on` lines only, so a lone merging ticket ends it.

## Shapes considered
1. Wrap each log call in `stop()` in try. Leaves every other side step able to fail the same way.
2. Mark agent processes by environment variable. `ps -E` is unavailable in the sandbox and hides Apple binaries.
3. Chosen: logging never throws; the main thread owns the end of the run (kill what is left, then release);
   each scratch folder registers "what was left by this command" (in its folder, or a new orphan in its checkout).
   `halt()` ends those without the state folder; agents also end them as their try ends.

## Attribution (who step 3 may end)
In the agent's TMPDIR: anything. In the ticket's checkout: only orphans (parent 1) that were not there before the try.
Never running agents or the orchestrator's own checks (they have a living parent), other trees or other projects.
Keeper: merging tickets count as work; a look with nothing else sleeps as long as for a pause and is not "quick".

## Removed or simplified
- `endNow`, `killDescendants` and the worker's own `release` collapse into one end-of-run path in `watchOver`.
- `killDescendants` goes; the final kill reuses `endProcesses`.

## Files
orchestrator.mjs, lib/{proc,scratch,state,agents}.mjs, keep-tickets-running.sh, tests, README.md.

## Risks
- In a main checkout (one ticket at a time) a program the owner detaches there during a try (`nohup`) looks
  like an agent's leftover. One with a living parent, such as a shell's job, is safe. Same rule as ACH-56.
- One more `lsof` per command and agent.
