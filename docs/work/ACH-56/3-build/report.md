# ACH-56 report: a stop is a clean stop

## Changed
- SIGINT or SIGTERM on `run` and `decide` ends every command and its descendants (SIGTERM, SIGKILL after 2 s) and saves
  each ticket in work as `resume`, unfinished changes committed (`keepWork`, as at a pause).
- The next run does the same for a dead run, from `working` marks in `state.json` and the scratch `owners` files.
- After FAIL 1 and 2: remote git runs beside the run; a worker thread does the work, so a signal is always heard and
  the hard end comes after 8 s; after a crash other processes in the main checkout are left alone.
- After FAIL 3: a merge, rebase or commit cut off in the main checkout is put back by the next run (one marker in
  `git()`/`quietGit()`). `retry --keep` waits until a killed run's ticket is saved. `lsof` by its full path.
- After FAIL 4: only a merge commit with the run's own subject on the noted base is ever undone; a refused merge is
  aborted and its note dropped; with publishing on, recovery runs before the base is synced; the stash of a cut-off
  merge is `orchestrator interrupted`, which tidy keeps.
- A run that dies on its own error drops its mark, so its ticket is blocked next time, not retried by itself.

## Removed or simplified
Four process-lookup functions became one `processes()` table; `removeOwnScratch`, `halted()`, two twice-defined
constants and a `git worktree prune` are gone; local merges share `mergeUnchecked`; stop and crash share one recovery.

## Proof
`sh scripts/gates.sh`: 661 pass, 0 fail, twice. `drive.mjs all` (check request 1 of this try): 54 flows pass.
Failing before their fix: hand merge after a conflict and after a kill, publishing on, a refused decision-log merge,
the owner's file in the stash (FAIL 4); cut-off merges and rebase and the hand retry (FAIL 3); earlier ones likewise.
Random kill and stop trials, two tickets with auto-merge: before the fix for FAIL 3, 80 of 90 ended well; on the
final code paths 144 of 144, half of them with publishing on. Tests `stop 1:` to `stop 8:` are in `stop.test.mjs`.
The ten-seconds test allows 10 s against an 8 s limit, so a very slow machine could fail it.

## Gate failures
None in this try. In the try before, `ship.test.mjs` "a failed check and a closed pull request..." failed once. It wants
the first look at a pull request within 150 ms of the start. With 4 busy loops: master 1 of 16 fail, this branch
6 of 16 (inferred cause: remote git now returns through an async process). The test was not changed.

## Not verified
- A real Claude builder, a real GitHub pull request, a real hanging network connection, `/proc` on Linux.
- A stop during an arena and crash recovery through `decide` have no test (a verifier tried both by hand).
- A hand-started run cannot be asked for an SSH passphrase or signing PIN: its git has no terminal.
- After a killed run a hanging `git push`, or a server a dead agent left in the main checkout, stays alive.
- After a cut-off run, a merge the owner has half done in that checkout is aborted; each cut-off can leave one stash.
