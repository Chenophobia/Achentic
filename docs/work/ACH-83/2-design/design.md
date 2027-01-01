# ACH-83 design

## Part 1: the slowest tests (watcher's note, built first)
`processesOnDarwin` read every program's folder with `lsof` on each look, and the wait loop looked every 50 ms.
`lsof` is about 11 ms + 0.3 ms per folder. Chosen: `ps` for the list (`lsof` where `ps` is refused), folders only for programs that
can matter, fewer looks, shared between waits. The real `git` on a Mac. Example repositories built once and copied.
Risk: a program older than the ticket that only later moves into its folder is no longer ended.

## Part 2: one round, at GitHub
Found: builder, `command`, judge, `catchUp` and `checkTree` each run `scripts/gates.sh`; the pull request opens after the verdict
and `--auto` leaves the proof to GitHub's branch protection; `reconcile` only knows the result FAILURE.
Shapes: (a) a waiting step in the build loop until GitHub is green, then merge: holds a worker 15 minutes, second merge path;
(b) keep `--auto` and require protection: proof depends on a setting Achentic cannot see;
(c) round beside the judge, then the existing merge watch finishes it. Chosen (c): Achentic merges itself with
`--match-head-commit`, only when the checks of that exact commit are green and the judged commit covers it.
- Mode per ticket, fixed at its start: `github` needs a pull request flow, a quick gate line, and the project saying so
  (`achentic.json` on the base branch, `{"round":"github"}`, or `ACHENTIC_ROUND`). Anything else is `machine`.
  Saying so is the "private repository was checked" switch: nothing moves over unasked.
- `rounds.mjs`: reads the checks of a commit, logs each round, starts a cancelled, timed-out or silent one again once. A close
  and reopen is marked on the round first and done on the next look, so a failure between the two is finished later.
- Watched: tickets in `merging`, and passed ones waiting for the owner while their round runs (no merge, only send back or block).
- `machine` local merge: the gates run again only when the merged tree differs, beyond records, from the commit that passed them.
- "Judged code covers the head": every commit since the judged one joins the base or changes only records.
- The project's own check (browser drive) stays on the machine: it is the running app, not the test round. Judge does not repeat it.
Files: `rounds.mjs` (new), `pipeline.mjs`, `ship.mjs`, `agents.mjs`, `orchestrator.mjs`, role files, templates, fake `gh`, tests.
Risks: where records stay on the branch (`docs/ADR.md`) they are committed after the tests started and start them again;
a wrong reading of GitHub's answer could stop merges (never merges on doubt).

## Removed or simplified
- `pidsSnapshot(dir)` loses its folder lookup. `failureDetail` moves to `rounds.mjs`, one reader of GitHub's checks.
- The judge's own gate run and the builder's advice to run the whole check go.
