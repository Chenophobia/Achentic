# ACH-90 build report
## Since the last verdict (judged commit d39babb)
- Fault (line 9, points 1 and 3), a pause in the contest plus a changed ticket lost the new question: kept answers now belong to the question and ticket text they were given for, else the architect is asked again.
- Only `decide()` writes the settled list, from the words that call was asked; the loop in `work()` marks nothing. The ruling and asked-again prompts carry the question.
- Table test `architect-stops.test.mjs`: 8 stops by 3 changes meanwhile. Point 6, Checklist 9 was untrue: corrected below.
- Found while merging master (ACH-83, 87, 94, both sides kept): a judge's question was dropped when the tests at GitHub failed beside it. It is kept and asked before the builder goes on (test in `rounds.test.mjs`).
- GitHub on 68159a2, 1 failure: `guides.test.mjs`, because `orchestrator/README.md` and `setup/SETUP.md` still named removed settings. Only those table rows were changed, to the architect's two settings.
## What changed and why
- One read-only architect decides hard-to-undo choices, and only it opens the arena.
## Removed or simplified
Router and arena judge prompts and calls, their model and effort settings, `ACHENTIC_ARENA_AUTO`, `ACHENTIC_ARENA_LENSES`,
`Arena: N` parsing, the unknown-lens notice, two builder prompt parts, run state `plan` and `planning`, question keys.
The standard-matching rule is one function (`accepts`).
## Proof
- On d39babb the table test failed 24 of 25: 10 for the fault itself, 14 because keys were stored, not words. The rounds test failed before its fix.
- The covering test files pass, and `private-names`. `guides.test.mjs` failed here as on GitHub, then passed. `sh scripts/gates.sh quick`: exit 0.
## Gate and test failures met, and how resolved
- The merged role list in `effort.test.mjs` was in the wrong order; fixed.
- Here only: `workers.test.mjs` takes this session's `ACHENTIC_HELPERS` from the environment; it passes with that unset.
## Limits to look at after the first real rounds
Researcher: $8 and 15 minutes per round. Architect: the verdict limits, $8 and 30 minutes by default.
## Could not verify
- The two real questions (clear winner, contest) with time and cost: this sandbox cannot reach Claude.
- Whether real Claude keeps to the answer form, asks with the line, and resumes its session.
- The wait checker, the writer of notes after a merge and the first-pages writer have no way to ask.
- Not changed, from the notes: an answer with one option passes; `ACHENTIC_ARCHITECT_EFFORT` can lower the level.
- A ticket changed on the base branch while its run is going is read when a run next starts it. The project check was not asked for: no screen changes.
## For the documentation writer
- Out of date: `CLAUDE.md` (names the routing call and the judge between designs; not mine to edit), the prose of `orchestrator/README.md` and `setup/SETUP.md` (routing, `Arena: N`, arena judge, the lens now named structure), `docs/00-crash-course.md`, `docs/08-phases.md`, `docs/05-unverified.md`.
- New: the judge and the writer can ask; the three-choice stop.
## Checklist
1. `roles/architect.md` (opus, xhigh, read only) and `decide()`. Ticket lines, builder, judge and documentation writer hand it a question (`choiceIn` in `lib/agents.mjs`).
2. `read()` and `writeDecision()` in `lib/architect.mjs`: `## Decided by the architect` in the ticket holds choice, must follow, what can go, undo and the check.
3. The loop in `work()` and `handOver()`; tests "line 3", and in `queue.test.mjs` another ticket merging while one waits.
4. `contest()` in `lib/arena.mjs` and `rulingPrompt()`; the role file and rubric carry the scoring and merging.
5. Ruling prompt takes agreeing designs without points; one second contest with the sharper question, then `RESULT: ARENA` is refused.
6. Router and arena judge deleted; `questionsIn()` turns an `Arena:` line into a question.
7. `roles/researcher-structure.md`, named Structure.
8. A line in the decision log (`composeEntry`), and `docs/adr/<id>.md` where the project's standard accepts it. Ticket cleanup removes neither.
9. A line marking `Security: yes` that a run reads asks before its next build, also when written during a pause or stop; every agent's instructions send logins, keys, private data and money to the architect.
10. The form and `read()` require `Against a stranger:` with words after it under every option; asked again once, then the ticket stops.
## Beyond the checklist
- A ticket line `Architect: <question>`, also in `tickets/TEMPLATE.md`.
- After three choices on a ticket the next one stops it until somebody sends it back.
- Mission control names the architect and its "deciding" step; the review names an arena winner without a record page.
