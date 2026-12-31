# ACH-63 design: a wait holds a ticket only when it is needed

## Found
- `dependsOn` (sensors/lib/tickets.mjs) is the only reader. "Which waits are still open" is written three times: pipeline `unmet`, and twice in mission-control/lib/data.mjs.
- A self-wait is silently dropped; a circle or a missing ticket holds for ever with no word. Nothing reads the reason for a wait.
- With parallel > 1 the main checkout stays on base while builds run in worktrees; with 1 it is on the ticket branch, so tickets can only be rewritten between builds.

## Data shape
- In the ticket: `Depends on: A-1, A-2`, one `Needs from A-1: <sentence>` per wait. Taken out: `Not waiting for A-1: <reason>` or `Not waiting for A-1, covered by A-2: <reason>`.
- In `<home>/waits.json`: one answer per wait, `"A-3>A-1": {key, answer: needed|part|not needed, reason, part}`. `key` hashes both tickets without their wait lines, plus this wait's sentence.
  So the same text is asked once, a changed one again, and taking one wait out does not re-ask the others.
- One module, orchestrator/lib/waits.mjs: read the graph, find dead ends, reduce covered waits, ask, apply. Apply derives edits from (ticket texts + stored answers), so it is idempotent.

## Shapes considered
- Answers written into the ticket: travels with the file, but every kept wait costs a commit and changes the text it was keyed on. Rejected.
- Answers in state.json: `decide`/`run` rewrite it whole, so the writer's command would race a run. Rejected.
- A separate waits.json written by rename (chosen).

## Decisions
- Asking runs beside the builds, never before a ready ticket. With nothing ready a run stays for the answer, but keeps looking at pull requests, inbox, decisions and queue.
- A failed or unreadable ask stores nothing. It is asked again after the next ticket lands and in the next run.
- Covered waits come out without an agent. If a link of the covering chain later goes away, the covered wait is put back and checked: no wait is lost.
- Circle, self and missing are found from the graph alone and named in status and mission control.
- `orchestrator.mjs waits` changes no ticket and makes no commit; it keeps its answers so the run does not ask again.
- Checker model: the verifier's. No new setting.

## Removed or simplified
- The three copies of "open waits" become one function; the two "Waiting for ..." card branches in mission control give way to one list of waits.

## Files
orchestrator/lib/waits.mjs (new), pipeline.mjs, orchestrator.mjs, sensors/lib/tickets.mjs, mission-control (lib/data.mjs, public/index.html, demo-home), tools/verify/flows.mjs, tests, orchestrator/README.md, both TEMPLATE.md, template/CLAUDE.md.

## Risks
- A wrong "not needed" costs a build: the prompt says to answer "needed" when unsure, and only that exact answer with a reason removes.
- Existing stand-in plans must not have a step eaten by the new question (fake-claude).
- ACH-62 and ACH-64 touch mission control too: keep the page change small.
