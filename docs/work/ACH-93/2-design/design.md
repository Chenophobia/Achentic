# ACH-93 design

## Found
- Every start goes through `pipeline.startable`; `heldFor` is the one filter there.
- Every agent is started by `agents.mjs send`; folders it closes become edit-deny rules and sandbox `denyWrite`.
- Mission control's door lets the machine itself in without a sign-in, so the new routes need more than the door.
- ACH-91 and ACH-92 are not built, so lines and sections are read from tickets written by hand.
- Already there: `Breaking:`, `Epic:`, pauses, the held-breaking-bug alert, retry and reject.

## Shapes considered
1. Trust an `Approved:` line on the ticket. Refused: builders commit, so the line proves nothing.
2. A new status in `state.json`. Refused: a second truth beside the ticket, and it needs the run lock.
3. Chosen: why a ticket waits is a pure function of its text; each answer is one file, created once
   (exclusive link), under `<home>/yes/<project>/`, a folder closed to every agent.

## Chosen
- `why = disagreement | rule | massive | not-asked`; a stuck ticket is the fifth case and uses retry or reject.
- Gate inside `heldFor`, off unless `ACHENTIC_ASK=1`. Tickets ready when first seen on are listed as approved.
- The subject is the ticket, or `epic-<id>`; an epic yes names its tickets, so a later one asks again.
- `/api/queue/yes|no|more`: a request from the machine itself counts only with the access word.
- `Approved:` and the owner's pick are written on the ticket when it starts, for readers only.
- Ask me more: an agent that can only read the project, started by `orchestrator.mjs answer`.

## Removed or simplified
- The two copies of the inbox `classified` became one; the four copies of a ticket's `## Constraints` one.
- The section reader moved from `judge.mjs` to `sensors/lib/tickets.mjs` instead of being copied.

## Files
New: `orchestrator/lib/yes.mjs`, `orchestrator/lib/question.mjs`, `mission-control/lib/yes.mjs`, one test file.
Changed: pipeline, order, agents, waits, check, judge, alerts, orchestrator; mission control's server, door,
worker, queue, data, decide, preview; sensors' tickets, errors, verify-live; intake's issues.

## Throughput checkpoint
Blocking first: reading a ticket and storing an answer. Independent streams: n/a, no helper was free.
Shared state: one file per answer. Smallest split: one owner, since the parts are coupled.

## Risks
- Outside text (issue body, error output) posing as a ticket line: fenced or quoted text is not read.
- What concerns safety is in `.verify-evidence/private-note.md`.
