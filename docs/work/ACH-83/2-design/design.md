# ACH-83 design

## Part 1: the slowest tests (watcher's note, built first)
`processesOnDarwin` read every program's folder with `lsof` on each look, and the wait loop looked every 50 ms.
`lsof` is about 11 ms + 0.3 ms per folder. Chosen: `ps` for the list (`lsof` where `ps` is refused), folders only for programs that
can matter, fewer looks, shared between waits. The real `git` on a Mac. Example repositories built once and copied.
Risk: a program older than the ticket that only later moves into its folder is no longer ended.

## Part 2: one round, at GitHub
Found: builder, judge and merge steps each ran the gates; `--auto` left the proof to branch protection.
Shapes: (a) wait in the build loop for green: second merge path; (b) `--auto` with protection: a setting Achentic cannot see; (c) round beside the judge, then the existing merge watch finishes it. Chosen (c): Achentic merges itself with
`--match-head-commit`, only when the checks of that exact commit are green and the judged commit covers it.
- Mode per ticket, fixed at its start: `github` needs a pull request flow, a quick gate line, and the project saying so
  (`achentic.json` on the base branch, `{"round":"github"}`, or `ACHENTIC_ROUND`). Anything else is `machine`.
  Saying so is the "private repository was checked" switch: nothing moves over unasked.
- `rounds.mjs` reads the checks of a commit and starts a cancelled, timed-out or silent round again once. A round is recorded at
  the push, in `state.rounds`; `setTicket` and `forgetTicket` log one its ticket no longer follows, so no path can drop a line.
- Watched: tickets in `merging`, and passed ones waiting for the owner while their round runs (no merge, only send back or block).
- `machine` local merge: the gates run again when the merged tree differs from the commit they ran on, beyond Achentic's own
  records. A guide page counts, the changelog too, so pages written after the gates are gated at the merge.
- "Judged code covers the head": every commit since the judged one joins the base or changes only records.
- The project's own check (browser drive) stays on the machine: it is the running app, not the test round. Judge does not repeat it.
Risks: records kept on the branch start the tests again; a wrong reading of GitHub stops merges (never merges on doubt).

## Judge beside GitHub (checked against the code)
| GitHub \\ judge | works or slow | pauses at limit, or run stopped | said yes | said no | owner's yes awaited |
|---|---|---|---|---|---|
| running | wait | same commit and round on resume | watch, merge on green | round left, builder | watch |
| green | wait for the judge | same round, no new tests | merge | builder | stay, no merge |
| red | judge stopped, builder | builder (seen on resume) | builder | builder gets both | builder |
| out of time | rerun once, then builder | same | same | builder gets both | same |
| never started | again once, then judge stopped, blocked | same | blocked | blocked, reason is GitHub | blocked |
| clash with main | wait, judge goes on | same | join; clash: builder | builder; clash shows after a pass | wait; yes: builder |
| not reachable | wait | pause again | wait | builder | wait |
| closed, not reopened | reopen again | new draft, old reopen dropped | new pull request | new draft for the fix | finish reopen |
| new commit: main / stranger | join after pass / push refused, blocked | same | judge and test again / blocked | next draft: blocked | yes joins / blocked |

## Removed or simplified
- `pidsSnapshot(dir)` loses its folder lookup. `failureDetail` moves to `rounds.mjs`, one reader of GitHub's checks.
- The judge's own gate run and the builder's advice to run the whole check go.
