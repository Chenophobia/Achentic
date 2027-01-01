# ACH-93 design

## Found
- Every start goes through `pipeline.startable`; `heldFor` is the one filter there.
- Every agent is started by `agents.mjs send`; folders it closes become edit-deny rules and sandbox `denyWrite`.
- Mission control's door lets the machine itself in without a sign-in, so the new routes need more than the door.
- The queue service does not load the settings file, so its environment cannot say whether the switch is on.
- ACH-91 and ACH-92 are not built, so lines and sections are read from tickets written by hand.

## Shapes considered
1. Trust an `Approved:` line on the ticket. Refused: builders commit, so the line proves nothing.
2. A new status in `state.json`. Refused: a second truth beside the ticket, and it needs the run lock.
3. Take the "already waiting" list at the first look with the switch on. Refused after the first verdict: that
   look can come after a new ticket was filed.
4. Chosen: why a ticket waits is a pure function of its text; each answer is one file, created once
   (exclusive link), under `<home>/yes/<project>/`, a folder closed to every agent.

## Chosen
- `why = disagreement | rule | massive | not-asked`; a stuck ticket is the fifth case and uses retry or reject.
- Gate inside `heldFor`. The switch is `ACHENTIC_ASK=1`, read by every process from the settings file too.
- The approved list is written only while the switch is off, and only by the queue service and a run, never a look.
- One answer slot per question (`why` and ticket, or the epic), so a later question is still open.
- `/api/queue/yes|no|more`: a request from any address of this machine counts only with the access word.
- `Approved:` and the owner's pick are written on the ticket when it starts, for readers only.
- Ask me more: an agent that can only read the project, started by `orchestrator.mjs answer`.

## Removed or simplified
Two copies of `classified`, four of `## Constraints`, the section reader, the atomic write, two address
lookups and two "waits on you" listings are one each. The first-look list and its timestamp are gone.

## Files
New: `orchestrator/lib/yes.mjs`, `question.mjs`, `mission-control/lib/yes.mjs`, one test file. Changed: the
orchestrator, mission control, sensor and intake files around them. No screen.

## Throughput checkpoint
Blocking first: reading a ticket and storing an answer. Independent streams: n/a, one owner, no helper was free.
## Risks
- Outside text (issue body, error output) posing as a ticket line: fenced or quoted text is not read.
- What concerns safety is in `.verify-evidence/private-note.md`.
