# ACH-90 design: one architect decides

## Found
- The router and the arena judge are inline prompts in `orchestrator/lib/arena.mjs`; no role file.
- The arena runs only before the first try. A builder cannot stop for a choice.
- Records already go to `docs/adr/<id>.md`, which ticket cleanup keeps. No foreman exists yet.
- The arena commits before the builder starts, so "ended without a commit" never fires on such tickets.

## Shapes considered
1. Architect as a fourth step inside `arena()`, beside the router. Keeps two deciders.
2. A new ticket status "waiting for architect" with a second scheduler pass. Much new state.
3. Chosen: `decide(question)` is the one way to a choice; the arena is only the research and
   critique rounds it may call. Ticket lines and a builder's last line `ARCHITECT: <question>`
   both feed it. The ticket's run keeps one field `choice`: `{question}` then `{decided}`.
   Inside the same try, so no try is used and other tickets run on. It replaces `plan`/`planning`.

## Shape
- `roles/architect.md` verbatim from the ticket. Question and answer form are appended by code.
- Questions before the build come from `Security: yes`, `Architect:`, `Arena:`/`Crew:` lines.
- Code checks the answer (sections, a stranger sentence per option, RESULT line, 2+ researchers),
  asks once more, then stops the ticket. No silent fallback to building without a decision.
- DECIDED: four sections word for word into the ticket, whole answer into `docs/adr/<id>.md`.
- ARENA: contest, ruling by the same architect session; ARENA again once means a sharper question.
- At most three architect choices per ticket, so a builder cannot loop.

## Removed or simplified
- Router prompt and call, arena judge prompt and call, their two effort defaults and model settings.
- `Arena: N` default order, lens-count parsing (`arenaOf`, `lensesFor`), unknown-lens notice.
- `ACHENTIC_ARENA_AUTO`, `ACHENTIC_ARENA_LENSES`, builder's two arena prompt sections.
- Run state `plan` and `planning` become one field `choice`.

## Files
`orchestrator/lib/{architect,arena,pipeline,agents,models,lenses,checklist}.mjs`, `orchestrator.mjs`,
`roles/{architect,builder,researcher,researcher-structure}.md`, `sensors/lib/tickets.mjs`,
`mission-control/lib/{crew,data}.mjs`, `tickets/TEMPLATE.md`, tests.

## Risks
- Security tickets now cost an extra xhigh Opus call. That is what line 9 asks.
- "Touches logins" is judged by the ticket's writer and the builder, not by code.
- Real Claude cannot be reached here, so the real questions with time and cost stay unmeasured.
