# Verdict on ACH-80: a log on every ticket

The goal is that you can read on every ticket who worked, how hard they thought, what they decided and why. In my runs the change does that, with two small notes below. No real agent has run through it yet.

## What I ran
| Run | Result |
|---|---|
| `sh scripts/gates.sh quick`, as the ticket asks of the judge | Green |
| Full `sh scripts/gates.sh` | No result: stopped at my 10-minute limit, with machine load around 27 |
| The covering test files: log, reading, private names, docs, waits, ship, parallel and all of mission control | 471 of 471 passed |
| The project's own check (read from `orchestrator-check.txt`, not run by me) | 41 of 41 flows passed |
| A full ticket with stand-in agents, watched live through mission control's server | See below |
| The log of all 87 real Achentic tickets, from a copy of the records | No errors, 535 lines, one ticket without a line; an unknown ticket gives 404 |
| My own comparison of what the last 50 sessions showed with what was counted | 1,045 of 21,622 lines missed, **4.8%** (limit 10%) |
| `tools/measure-reading.mjs` on the real records | Matches the report's table, with one more reviewer session |

**The live ticket.** It went through a failed check, an account limit, a restart, a judge who never gave the four lines, and a merge.
- The server showed each new line while the work ran, and nothing was lost over the restart.
- The judge was asked once more, and the line then said "missing: the agent did not say".
- The merge line said 4 lines added and 3 removed, which matches git once the notes and the ticket file are left out.

**My own made-up record.** With a helper, overlapping reads, notes and a lock file, it gave exactly the 21 of 200 lines I had worked out beforehand.

## What I found
1. **Two different rules share one name (note).** `isCode` in `orchestrator/lib/reading.mjs` and the older `isCode` in `orchestrator/lib/docs.mjs` decide different things. Both are needed, but the shared name can mislead a later reader.
2. **My miss rate is higher than the report's (note).** I got 4.8% and the report says 3.1%. My method also counts lines that had moved on another branch. Both are well under the limit.

## What I could not check
- A real agent run: whether real agents give the four lines, and the whole log of one real ticket. The installed Claude program does list the `--session-id` option the change uses. The report says this openly.
- Anything in a browser. No page changed.

## Left behind
- My stopped gates run left four test processes: 66784, 66849, 81292 and 81572. The sandbox did not let me end them, so **they still need to be stopped**. Their folder is `/private/tmp/ach-ae38-QUs5jY/t-OB5cqc`.
- Both of my servers are stopped, ports 7310 to 7319 are free, and the repository is unchanged.
- The permission check refused some forms of my commands. I ran the measurement as a shorter inline script instead.

## Checklist
CHECK done-check 1: PASS - In my live run every agent start had a line with agent, model, effort, time and usage, all written by code.
CHECK done-check 2: PASS - The stand-in agents' four lines were kept, and a judge without them was asked once more and then marked as missing.
CHECK done-check 3: PASS - The live run wrote a line for the switch, the failed gate with its reason, the pause and the merge.
CHECK done-check 4: PASS - The merge line said 4 added and 3 removed, which matches git's own count of the code files.
CHECK done-check 5: PASS - Mission control's server showed the builder and the reviewer as still working while they ran.
CHECK done-check 6: PASS - My own made-up record with a helper gave exactly 21 of 200 code lines and 30 lines of notes.
CHECK done-check 7: PASS - Over the last 50 real sessions 4.8 percent of recognisable code lines were missed, and the README calls the number an estimate and names what is not counted.
CHECK done-check 8: PASS - The passing tests show the mean over ten tickets, the warning in the real status command, the changeable limit and the left-out tickets with their reasons.
CHECK done-check 9: PASS - The report holds the comparison table, and rerunning the tool gave the same shares with one more reviewer session.
CHECK done-check 10: PASS - After a pause, a send-back and a freshly opened state, all earlier lines were still in the log.
CHECK done-check 11: PASS - All 87 real tickets from before this change answered without an error and showed what is known.
CHECK typing: PASS - The change is plain JavaScript and adds no type escape of any kind.
CHECK comments: PASS - The comment gate is green and the diff adds no comment to the code.
CHECK subtract: PASS - Four copies of saving a run became one, and the helper-file finder and the reader that skips broken lines each have one home.
CHECK lean: PASS - I found no near-duplicate or dead code from this change, only two different rules that share the name isCode.
CHECK notes: PASS - The design note and the report match the code and my reruns, and they name what was not proven.
CHECK docs: N/A - The repository has no scripts/docs-standard.json; the new section in orchestrator/README.md matches the code.

DECIDED: Every ticket now keeps a log in plain words of who worked on it, what they decided, why, and how it ended.
DECIDED: How much of the code each agent reads is counted as an estimate, and you are warned when a project's last ten tickets average more than 30 percent.
DECIDED: Older tickets show only what was recorded at the time, and the log says so instead of guessing.

VERDICT: PASS+NOTES
