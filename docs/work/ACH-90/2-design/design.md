# ACH-90 design: one architect decides

## Found
- The router and the arena judge are inline prompts in `lib/arena.mjs`; the arena runs only before a build.
- The template's docs standard accepts `docs/ADR.md` and no page under `docs/adr/`. No foreman exists yet.

## Shapes considered
1. Architect as a fourth step inside `arena()`, beside the router. Keeps two deciders.
2. A new ticket status "waiting for architect" with a second scheduler pass. Much new state.
3. Chosen: `decide(question)` is the one way to a choice; the arena is only the research and critique
   rounds it may call. Any agent on a ticket asks with a line `ARCHITECT: <question>`.
4. After the first verdict: the open question and the count were in the run record and the ticket text.
   Rejected. Every stop rebuilds the record, and anybody can type the text.
   Chosen: one small file per ticket in the orchestrator's state, `choices/<id>.json`.
5. After later verdicts: a count, then keys and answers kept by step, settled questions never put. The file
   holds their words, written only by `decide`; a kept answer belongs to one question and ticket text.

## Shape
- `roles/architect.md` verbatim from the ticket. Question and answer form are appended by code.
- Questions come from `Security: yes`, `Architect:`, `Arena:`/`Crew:` lines: in the ticket here, on the base
  branch now, or in a command-line note. No pass is accepted, before or after catching up, while one is open.
- Code checks the answer, asks once more, then stops the ticket. It never builds without a decision.
- Whoever asks (builder, judge, documentation writer), the builder then goes on; no try is used.
- After three decisions the next question stops the ticket. Sending it back gets that one decided.
- A typed "Decided by the architect" heading is renamed before the first build; one written later is sent back.
- The choice goes into the ticket and the decision log; a record page only where the standard accepts it.

## Removed or simplified
- Router prompt and call, arena judge prompt and call, their effort defaults and model settings.
- `Arena: N` default order, lens-count parsing, unknown-lens notice, `ACHENTIC_ARENA_AUTO`, `..._LENSES`.
- Run state `plan` and `planning`, and a key for each question, are gone: a question is its own words.
- The standard-matching rule for the decision log is now one function, `accepts`, used for both paths.

## Files
`orchestrator/lib`, `orchestrator.mjs`, `roles/*.md`, `sensors/lib/{tickets,log}.mjs`, `mission-control/lib`, tests.

## Risks
- Security tickets now cost an extra xhigh Opus call. That is what line 9 asks.
- "Touches logins" is judged by the ticket's writer and the agents, not by code.
- Real Claude cannot be reached here, so the real questions with time and cost stay unmeasured.
