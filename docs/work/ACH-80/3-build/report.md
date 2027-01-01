# ACH-80 build report

## Reading before this change (done-check 9)
`node tools/measure-reading.mjs ~/.achentic/Achentic .`, each session once, against today's code (about 40,900 lines):

| Agent | Sessions | Middle share | Highest share | Middle lines of notes |
|---|---|---|---|---|
| Builder | 95 | 7.1% | 34.6% (ACH-83) | 398 |
| Reviewer | 193 | 4.2% | 11.4% (ACH-81) | 89 |

The middle session is well under the 30% target; the highest builder session is above it. Saved output that an agent opens is counted. The count is an estimate (the README names what it misses). Of code lines the last 50 sessions displayed, in files unchanged since, 3.1% were not counted (limit 10%); 10,909 lines compared. The wait checker is not measured: its record does not say where the project was.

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
- Each round ran the covering test files and `gates.sh quick`, also after merging ACH-81, ACH-86 and ACH-82 (a paused ticket's log then showed an agent that never started; fixed). The full round is left to the run. Last, ACH-79 merged: a judge's "no" now takes its failed points and lines from ACH-79's answer, and the guide-page send-backs write a line. 233 covering tests and `gates.sh quick` pass.

## Failures and what I did
- The verifier failed done-check 7: a path in a variable, a subshell, a leading `NAME=value` and merge diffs counted as nothing. All count now, also `awk` line ranges; test failed first. ACH-69 gives the verifier's 7,656 lines.
- Earlier verdicts, all fixed with tests: send-backs with no line or no reason (a judge's "no" now lists its failed points and lines); reading missed after `cd` and in saved output; a wait check with no answer left no line; the baseline was missing.
- Earlier gate rejections showed `waits.test` "a ticket filed while a run ...", load-dependent, also failing without this change; `stop.test` "stop 2" failed once under load. ACH-83 fixes both.

## Not verified, and limits
- No real agent run with this change: real `--session-id`, whether agents answer with the four lines, and the whole log of one real ticket, which can only exist once this runs.
- A merge made by hand outside the run has no removed/added numbers, so it is never left out of the average.
- An asked-again answer costs one short extra call.
- The log is not deleted at release; the ticket says the disk ticket does that.
- No gate, CI, `CLAUDE.md`, `.claude/` or `package.json` change is needed.
