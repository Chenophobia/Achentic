# ACH-80 build report

## Reading before this change (done-check 9)
`node tools/measure-reading.mjs ~/.achentic/Achentic .`, each session once, against today's code (about 39,900 lines):

| Agent | Sessions | Middle share | Highest share | Middle lines of notes |
|---|---|---|---|---|
| Builder | 95 | 7.2% | 33.4% (ACH-83) | 382 |
| Reviewer | 186 | 4.3% | 11.7% (ACH-81) | 84.5 |

The middle session is well under the 30% target; the highest builder session is above it. Saved output that an agent opens is counted. Code shown by a script or a loop is not, so real shares can be higher. The wait checker is not measured: its record does not say where the project was.

## What changed
- Every ticket has `ticket-logs/<id>.jsonl`: agent starts with model, effort, time, usage and share read; four plain lines from the agent; switch, no, pause and merge lines with removed/added.
- `status` and mission control warn above `ACHENTIC_READ_LIMIT` (30). `GET …/tickets/<id>/story` serves the log. No page changed.
- The request for the four lines stays in code: a file in `orchestrator/roles/` would show as one more agent.

## Removed or simplified
One `keepRun` for four copies of "save output, record run"; `subagentFiles` and the reader that skips broken lines (`jsonl.mjs`) each have one home. The change still adds far more than it removes.

## Proof (done-check line → test)
- 1, 3, 4: `ticketlog.test` "every start, switch, no and merge", "a pause adds a line", "a send back from the command line"; `ship.test` merge line; `parallel.test` conflict line; `docs.test` writer send-backs.
- 2: "an answer without the lines is asked for once more"; 5, 11: "mission control gives a ticket's log".
- 6, 7: `reading.test`; 8: "a project's share is the mean"; 10: "the log stays whole over a retry and a new run". 9: the table above.
- This round: `reading`, `ticketlog`, `review` and `mission-control` tests and `gates.sh quick` pass. The full round is left to the run.
- After merging ACH-81 (conflicts in `worker.mjs` and `decisions.mjs`, both sides kept): `ticketlog`, `decisions`, `mission-control`, `notes` tests (79) and `gates.sh quick` pass.
- After merging ACH-86 and ACH-82: both sides kept in `arena.mjs` and `pipeline.mjs`. A paused ticket's log showed an agent that never started; the line is now written when it starts. 209 covering tests and `gates.sh quick` pass.

## Failures and what I did
- The verifier failed done-checks 7 and 1: a `cd` was applied twice, so later lines counted as nothing, and a wait check with no usable answer left no line. Both fixed, tests failed first. The ACH-73 session now counts the verifier's 966 lines.
- The verifier failed done-check 7: output Claude saved to a file and the agent then opened counted as nothing. It now counts as output of its command; test failed first. `git show … | grep -n` counts the named lines, not the file.
- The verifier failed done-check 3 again: a "no" kept the last lines of a message, which rarely held the reason. It now keeps the failed `CHECK` lines of a judge, the failed test or flow names taken from the full output, else the first lines. All 33 saved failing verdicts on this machine keep every failed check. An agent start that throws now ends its line.
- The verifier failed done-check 3: a merge conflict and a rejected documentation writer sent work back with no line. So did `retry` from the command line. All write a line now; tests failed first. `/bin/cat` and `then cat` are counted now.
- The verifier failed done-check 9: I had said the session records were out of reach without trying the tool on them. Run now; it also counted a continued session once per run, now once.
- Earlier gate rejections showed `waits.test` "a ticket filed while a run ...", load-dependent, also failing without this change; `stop.test` "stop 2" failed once under load. ACH-83 fixes both.

## Not verified, and limits
- No real agent run with this change: real `--session-id`, whether agents answer with the four lines, and the whole log of one real ticket, which can only exist once this runs.
- A merge made by hand outside the run has no removed/added numbers, so it is never left out of the average.
- An asked-again answer costs one short extra call.
- The log is not deleted at release; the ticket says the disk ticket does that.
- No gate, CI, `CLAUDE.md`, `.claude/` or `package.json` change is needed.
