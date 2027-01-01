# ACH-80 design: a log on every ticket

## Found
- Every agent starts in `claude()` (`orchestrator/lib/agents.mjs`): builder, reviewer, docs writer, researchers, judge, router, wait checker.
- `runs.jsonl` already holds model, cost, time, turns and effort. Nothing holds what was decided, and `runs.jsonl` rows are per run only.
- Claude writes a session record (`~/.claude/projects/*/<session>.jsonl`, helpers under `<session>/subagents/`). `Read` results carry numbered lines; `Bash`/`Grep` carry the command and its output, or a preview and the file the whole output was saved in, which counts when the agent opens it. A resumed run appends to the same record.
- Four places repeat "save output, record run" (pipeline, arena, docs, waits).

## Shapes
1. Build the log on reading from `runs.jsonl` and `orchestrator.log`: no new file, but no words, and `orchestrator.log` text is not a stable format.
2. Put the log in `state.json`: lost on "start over" (`forgetTicket`).
3. **Chosen:** an append-only `ticket-logs/<id>.jsonl` in the project's state folder. Survives retry, start over, restart and tidy. Reading folds a run's start and end into one line.

## Chosen
- `claude()` writes start and end (model, effort, time, usage, share read, notes read) for every ticket agent, appends the request for four `LOG-` lines, strips them from the reply, asks once more if absent, then writes "missing". A change of role adds a switch line.
- `pipeline` writes no and pause lines where it already learns of them; `decisions`/`ship` write the merge line with removed/added from `git diff --numstat`.
- `reading.mjs`: the code is the tracked files at the start of the run, without notes (`.md`), lock, generated, binary and `docs/work/` files. Exact lines where the record gives them, else the whole file.
- Project share: mean over the last ten tickets of each ticket's highest agent share; warn above `ACHENTIC_READ_LIMIT` (30). Left out: a change touching over half the code files, and the one adding `architecture.md`.
- Mission control: `GET …/tickets/<id>/story`. Older tickets get lines from `runs.jsonl`. No page changes.
- The wait checker answers in JSON about several tickets, so code writes a line into each ticket asked about, from that answer or saying that there was none.
- `tools/measure-reading.mjs` measures runs from before the log, for the comparison the ticket asks for.

## Removed or simplified
- The four copies of "save output, record run" become one `keepRun`.
- `subagentFiles` moves to `reading.mjs`, shared with mission control's transcript reader.

## Files
`orchestrator/lib/{reading,ticketlog}.mjs` (new), `agents`, `pipeline`, `arena`, `docs`, `waits`, `decisions`, `ship`, `orchestrator.mjs`, `mission-control/lib/{data,worker,transcript}.mjs`, tests, `test/fake-claude.mjs`.

## Risks
- A shell command can show code in ways the counter does not recognise (a script that reads files): under-count. Stated in the report.
- A missing log line costs one more short call. A failure to write the log must never fail a ticket.
