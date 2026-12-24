# ACH-56 report: a stop is a clean stop

## Changed
- SIGINT or SIGTERM on `run` and `decide`: every command and its descendants get SIGTERM, then SIGKILL after 2 s;
  each ticket in work is saved as `resume` with its unfinished changes committed (`keepWork`, as at a pause).
- The next run does the same for a dead run, from `working` marks in `state.json` and the scratch `owners` files.
- After FAIL 1: remote git runs beside the run; a worker thread does the work so the main thread always hears a signal;
  left-behind processes in scratch folders end; after a crash other processes in the main checkout are left alone.
- After FAIL 2: the hard end comes after 8 s, not 13, inside the ticket's ten seconds.
- After FAIL 3: a merge, rebase or commit cut off in the main checkout is put back by the next run. One marker in
  `git()`/`quietGit()` covers every such command; the record of an unchecked merge is written before the merge.
  `retry --keep` is refused while a killed run's ticket is not saved. `lsof` is called by its full path.
- A run that dies on its own error drops its mark, so its ticket is blocked next time, not retried by itself.

## Removed or simplified
Four process-lookup functions became one `processes()` table; `removeOwnScratch`, `halted()`, two twice-defined
constants and a `git worktree prune` in `recover()` are gone; stop and crash share one recovery path.

## Proof
`sh scripts/gates.sh`: 657 pass, 0 fail, twice. `drive.mjs all` (check request 1 of this try): 54 flows pass.
Random kill and stop trials, two tickets with auto-merge: 80 of 90 ended well before the fix for FAIL 3; after it
90 of 90, 180 of 180 and 90 of 90. Tests `stop 1:` to `stop 8:` are in `orchestrator/test/stop.test.mjs`.
Failing before the fix for FAIL 3: local merge cut off before and after its commit (4), rebase cut off (2), hand
retry (1); the owner's file after a clean stop failed on the fix's first version. Earlier tries' tests likewise.
The ten-seconds test allows 10 s against an 8 s limit, so a very slow machine could fail it.

## Gate failures
`ship.test.mjs` "a failed check and a closed pull request..." failed once in this try. It wants the run's first look
at a pull request within 150 ms of its start. With 4 busy loops: master 1 of 16 fail, this branch 6 of 16
(inferred cause: remote git now returns through an async process). The test was not changed.

## Not verified
- A real Claude builder, a real GitHub pull request, a real hanging network connection, `/proc` on Linux.
- A stop during an arena and crash recovery through `decide` have no test (a verifier tried both by hand).
- A hand-started run cannot be asked for an SSH passphrase or signing PIN: its git has no terminal.
- After a killed run a hanging `git push`, or a server a dead agent left in the main checkout, stays alive.
- A file the owner edits after a cut-off run is stashed with what was half written.
