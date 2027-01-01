# ACH-90 build report

## Since the last verdict (judged commit d852552)
- A1, a second `Security:` line hid `yes`: every line is read, also in lower case, bold or in a list (`isSecurity`, also for the judge's effort).
- A2, an earlier decision hid a later security mark: the orchestrator records which ticket questions are settled, not just a count; a ticket paused at the judge is asked too.
- B, bold empty stranger label accepted: markup is removed before the line must hold a word.
- Rewritten decision (note): the orchestrator keeps each decision's words, and the branch check sends back any change to them.
- Slow pattern and empty `ARCHITECT:` (notes): `choiceIn` reads line by line; a following `VERDICT:`, `PAGES:` or `LOG-` line is no question.
- Report claims: Checklist 9 and 10 were untrue for the cases above.
## What changed and why
- One read-only architect decides hard-to-undo choices, and only it opens the arena.
- Found while fixing: an architect pause before the build would have told the builder an earlier attempt existed.

## Removed or simplified
Router and arena judge prompts and calls, their model and effort settings, `ACHENTIC_ARENA_AUTO`,
`ACHENTIC_ARENA_LENSES`, `Arena: N` parsing, the unknown-lens notice, two builder prompt parts, run state
`plan` and `planning`. The standard-matching rule is one function (`accepts`).

## Proof
- This round's six new or extended tests failed on d852552 before any fix, and pass now.
- Covering test files: last runs all pass (279 in the build loop, 386 in log, docs, ship and mission control).
- `sh scripts/gates.sh quick`: exit 0. The project check, run through the check request: 41 flows passed.
## Gate and test failures met, and how resolved
- This round: none. Earlier: two `queue.test.mjs` pause tests failed in one batch (load, and a call log read mid-write).
## Limits to look at after the first real rounds
Researcher: $8 and 15 minutes per round. Architect: the verdict limits, $8 and 30 minutes by default.

## Could not verify
- The two real questions (clear winner, contest) with time and cost: this sandbox cannot reach Claude.
- Whether real Claude keeps to the answer form, asks with the line, and resumes its session.
- The wait checker, the writer of notes after a merge and the first-pages writer have no way to ask.
- Not changed, from the notes: an answer with one option passes; `ACHENTIC_ARCHITECT_EFFORT` can lower the level.
- A `Security: yes` added while a run is already judging or merging, with no further build, is not asked about.

## For the documentation writer
- Out of date: `CLAUDE.md` (still names the routing call and the judge between designs; not mine to edit), `orchestrator/README.md`, `setup/SETUP.md`, `docs/00-crash-course.md`, `docs/08-phases.md`, `docs/05-unverified.md`.
- New: `ACHENTIC_ARCHITECT_MODEL`, `ACHENTIC_ARCHITECT_EFFORT`; the judge and the writer can ask; the three-choice stop.
- Gone: `ACHENTIC_JUDGE_*`, `ACHENTIC_ROUTER_*`, `ACHENTIC_ARENA_AUTO`, `ACHENTIC_ARENA_LENSES`.

## Checklist
1. `roles/architect.md` (opus, xhigh, read only) and `decide()`. Ticket lines, builder, judge and documentation writer hand it a question (`choiceIn` in `lib/agents.mjs`).
2. `read()` and `writeDecision()` in `lib/architect.mjs`: `## Decided by the architect` in the ticket holds choice, must follow, what can go, undo and the check.
3. The loop in `work()` and `handOver()`; tests "line 3", and in `queue.test.mjs` another ticket merging while one waits.
4. `contest()` in `lib/arena.mjs` and `rulingPrompt()`; the role file and rubric carry the scoring and merging.
5. Ruling prompt takes agreeing designs without points; one second contest with the sharper question, then `RESULT: ARENA` is refused.
6. Router and arena judge deleted; `questionsIn()` turns an `Arena:` line into a question.
7. `roles/researcher-structure.md`, named Structure.
8. A line in the decision log (`composeEntry`), and `docs/adr/<id>.md` where the project's standard accepts it. Ticket cleanup removes neither.
9. Any line marking `Security: yes` asks before the next build, whatever other lines, typed headings or earlier decisions the ticket has; every agent's instructions send logins, keys, private data and money to the architect.
10. The form and `read()` require `Against a stranger:` with words after it under every option; asked again once, then the ticket stops.

## Beyond the checklist
- A ticket line `Architect: <question>`, also in `tickets/TEMPLATE.md`.
- After three choices on a ticket the next one stops it until somebody sends it back.
- Mission control names the architect and its "deciding" step; the review names an arena winner without a record page.
