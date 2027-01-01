# ACH-80 build report

**Not done:** done-check 9 (today's agents measured first) and the proof "the whole log of one real ticket". Session records are outside this checkout and no real agent can run here. For 9, run on the build machine, before this goes live:
`node tools/measure-reading.mjs ~/.achentic/Achentic <checkout>`

## What changed
- Every ticket has `ticket-logs/<id>.jsonl`: agent starts with model, effort, time, usage and share read; four plain lines from the agent; switch, no, pause and merge lines with removed/added.
- `status` and mission control warn above `ACHENTIC_READ_LIMIT` (30). `GET …/tickets/<id>/story` serves the log. No page changed.
- After a review: `git grep`, `git -C` and piped ranges are counted right; a timed-out agent still has a share; the wait checker writes a line.

## Removed or simplified
Four copies of "save output, record run" are one `keepRun`; `subagentFiles` has one home. The change still adds far more than it removes.

## Proof (done-check line → test)
- 1, 3, 4: `ticketlog.test` "every start, switch, no and merge"; "a pause adds a line"; `ship.test` merge line.
- 2: "an answer without the lines is asked for once more"; 5, 11: "mission control gives a ticket's log".
- 6, 7: `reading.test` (all); 8: "a project's share is the mean"; 10: "the log stays whole over a retry and a new run".
- `sh scripts/gates.sh`: ok, 922 of 922.
- `drive.mjs all`: first run 76 of 76; final code 75 of 76, `board` failed once on a scroll position and passed run alone.

## Failures and what I did
- An earlier full test run had 5 failures (signal stops, one wait check) while other tests ran beside it. Both files passed alone, and the gates then passed whole.

## Rejected once: gates exited 1
- Shown failure: `waits.test` "a ticket filed while a run ... waits for the check". It gives a hanging check 8 s of real time, and `T-5` must start within them.
- Same failure without this change. 26 copies at once: all fail, before and after. 20 copies: 4 of 40 before, 5 of 40 after.
- At rest on 4a71323 the gates pass, 922 of 922. This change's own tests passed 12 of 12 copies at once.
- Not fixed: the rules forbid editing a test to pass the gates. Proposed as its own ticket: the stand-in check ends once `T-5` and the idea have started, not after 8 s.
- The finding was cut short (1384 lines left out), so other failures in that run could not be read.

## Master merged in (ACH-78, ACH-77)
- The log hook now wraps master's way of starting an agent (role file, helpers, `--effort`). The request for the four lines stays in code, like the sandbox note: a file in `orchestrator/roles/` would show as one more agent.
- 13 test files covering the change and the conflicts: 217 tests; `effort.test` passed after the merge commit. Not run again: the full gates, as asked.
- The second rejection was cut short like the first. Timing tests named by the watcher (ACH-83 fixes them): `waits.test` "a ticket filed while a run ..." failed for me before; `stop.test` "stop 2" failed once in an earlier loaded run.

## Not verified, and limits
- No real agent run: real session records, real `--session-id`, and whether agents answer with the four lines.
- The share can be too low for code shown by a script, a loop or `xargs`.
- A merge made by hand outside the run has a merge line without removed/added, so it is also never left out of the average.
- An asked-again answer costs one short extra call.
- The log is not deleted at release; the ticket says the disk ticket does that.
- No gate, CI, `CLAUDE.md`, `.claude/` or `package.json` change is needed.
