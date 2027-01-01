# ACH-90 build report

## What changed and why
- One read-only architect now decides hard-to-undo choices (`lib/architect.mjs`, `roles/architect.md`).
- Before the build it is asked by ticket lines `Security: yes`, `Architect:`, `Arena:`. During the build by a
  builder whose last line is `ARCHITECT: <question>`; the same builder then goes on, with no try used.
- A security ticket whose architect gave no decision asks again on retry; it never builds without one.
- Fixed on the way: after a record was committed, "builder ended without a commit" no longer fired.

## Removed or simplified
Router and arena judge prompts and calls, their model and effort settings, `ACHENTIC_ARENA_AUTO`,
`ACHENTIC_ARENA_LENSES`, `Arena: N` parsing, the unknown-lens notice, two builder prompt parts, run state
`plan` and `planning` (now `choice`). Product code: about 115 lines added to changed files, 283 removed,
plus the new `architect.mjs`.

## Proof
- `sh scripts/gates.sh quick`: exit 0 ("gates: quick ok").
- Covering test files: all pass in their last run (batches of 47, 206, 244 after one fix in `queue.test.mjs`).
- `architect.test.mjs` run against the unchanged code: 23 of 23 fail.
- `roles/architect.md` compared with the ticket's block: identical.

## Gate and test failures met, and how resolved
- Architect got only the intro of its file: `role()` now also gives the whole text. Found by a test.
- The researcher rename had not run (a refused shell command): renamed.
- Decision page failed the template's docs check (wrong sections): it now has the five it requires,
  so the answer form gained "How it is checked", which also goes into the ticket.
- Old expectations updated: security tickets now call the architect (judge, orchestrator, queue tests);
  the architect file has no `skills:` line (effort test); the billed-models docs writer lists the new page.

## Limits to look at after the first real rounds
Researcher: $8 and 15 minutes per round. Architect: the verdict limits, $8 and 30 minutes by default.

## Could not verify
- The two real questions (clear winner, contest) with time and cost: this sandbox cannot reach Claude.
- Whether real Claude keeps to the answer form, and resumes its session for the ruling.
- No browser flow was run; no screen changed, only the role names mission control derives.
- "Other tickets go on" has no test of its own. The architect waits inside one ticket's own run.

## For the documentation writer
- Out of date: `orchestrator/README.md` (arena section, env table, effort), `setup/SETUP.md` (env tables),
  `docs/00-crash-course.md`, `docs/08-phases.md`, `docs/05-unverified.md` (add the runs above).
- New: `ACHENTIC_ARCHITECT_MODEL`, `ACHENTIC_ARCHITECT_EFFORT`. Gone: `ACHENTIC_JUDGE_*`, `ACHENTIC_ROUTER_*`,
  `ACHENTIC_ARENA_AUTO`, `ACHENTIC_ARENA_LENSES`. A machine that sets `ARENA_AUTO` no longer routes every ticket.
- A new record `docs/adr/<id>.md` has to be listed in `docs/README.md` in a project with a docs check.

## Checklist
1. `roles/architect.md` (opus, xhigh, read-only tools) and `decide()` in `lib/architect.mjs`. Askers are ticket lines and the builder; the reviewer and the documentation writer have no route.
2. `read()` and `writeDecision()` in `lib/architect.mjs`: `## Decided by the architect` holds choice, must follow, what can go, undo (and how it is checked).
3. `choiceAsked()` and the `choice` loop in `lib/pipeline.mjs`, builder.md; tests "line 3" (three).
4. `contest()` in `lib/arena.mjs` and `rulingPrompt()`; the role file and rubric carry the scoring and merging.
5. Ruling prompt takes agreeing designs without points; one second contest with the sharper question, then `RESULT: ARENA` is refused.
6. Router and arena judge deleted; `questionFor()` turns an `Arena:` line into a question.
7. `roles/researcher-structure.md`, named Structure.
8. `docs/adr/<id>.md` (`<id>-2.md` for a second choice), which ticket cleanup does not remove.
9. `Security: yes` always asks (`questionFor()`); builder.md sends logins, keys, private data and money to the architect. Code cannot see what an unmarked ticket touches.
10. The form and `read()` require `Against a stranger:` under every option; asked again once, then the ticket stops.

## Beyond the checklist
- A ticket line `Architect: <question>`, also in `tickets/TEMPLATE.md`.
- At most three architect choices per ticket, so a builder cannot loop.
- The no-commit check ignores the architect's own commits.
- Mission control names the architect and its "deciding" step.
