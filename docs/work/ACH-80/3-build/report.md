# ACH-80 build report

**Not done:** done-check 9 (today's agents measured first) and the proof "the whole log of one real ticket". Session records are outside this checkout and no real agent can run here. For 9, run on the build machine, before this goes live:
`node tools/measure-reading.mjs ~/.achentic/Achentic <checkout>`

## What changed
- Every ticket has `ticket-logs/<id>.jsonl`: agent starts with model, effort, time, usage and share read; four plain lines from the agent; switch, no, pause and merge lines with removed/added.
- `status` and mission control warn above `ACHENTIC_READ_LIMIT` (30). `GET …/tickets/<id>/story` serves the log. No page changed.
- After a review: `git grep`, `git -C` and piped ranges are counted right; a timed-out agent still has a share; the wait checker writes a line.
- The log hook wraps master's role-file way of starting an agent. The request for the four lines stays in code: a file in `orchestrator/roles/` would show as one more agent.

## Removed or simplified
Four copies of "save output, record run" are one `keepRun`; `subagentFiles` has one home. The change still adds far more than it removes.

## Proof (done-check line → test)
- 1, 3, 4: `ticketlog.test` "every start, switch, no and merge"; "a pause adds a line"; `ship.test` merge line.
- 2: "an answer without the lines is asked for once more"; 5, 11: "mission control gives a ticket's log".
- 6, 7: `reading.test`; 8: "a project's share is the mean"; 10: "the log stays whole over a retry and a new run".
- Seen passing: full gates 922 of 922 (before the master merges); after the first merge 13 covering files, 217 tests; `drive.mjs all` 76 of 76, later 75 of 76 (`board` once, passed alone).
- After the latest master merge (no conflicts): `sh scripts/gates.sh quick` ok. The full round is left to the run.

## Failures and what I did
- Gates rejections: the output was cut short. The failure shown is `waits.test` "a ticket filed while a run ... waits for the check", which depends on the machine's load and failed the same way without this change. `stop.test` "stop 2" failed for me once under load. ACH-83 fixes both; I changed neither.

## Not verified, and limits
- No real agent run: real session records, real `--session-id`, and whether agents answer with the four lines.
- The share can be too low for code shown by a script, a loop or `xargs`.
- A merge made by hand outside the run has a merge line without removed/added, so it is also never left out of the average.
- An asked-again answer costs one short extra call.
- The log is not deleted at release; the ticket says the disk ticket does that.
- No gate, CI, `CLAUDE.md`, `.claude/` or `package.json` change is needed.
