# ACH-73 design

## Found
- `crew.mjs` reads the step from the run log. No line is written when a step waits for a worker, so the waiting
  builder, writer or reviewer shows as `working`. With no project check, "gates passed" reads as the step `check`
  until the verdict, so "Check" counts as working while the reviewer waits or runs ("Auto check: 4 working").
- The ledger (`workers/seats.json`) already knows: an `agent` claim is at work, a `step` claim waits.
- Claude Code 2.1.212, tried against a local stand-in: a `context: fork` skill reaches `PreToolUse` as `Skill` with
  only its name; `PostToolUse` answers `status: "forked"`. So the hook must read the skill file to know beforehand.

## Considered
1. Log "got a worker" lines and parse them: a second copy of the ledger, wrong after a killed run.
2. Ledger decides who is at work, log decides which step: chosen. Arena seats need the lens to tell researchers apart.
For skills: count at `SubagentStart` (cannot refuse) against reading the frontmatter in `PreToolUse` (chosen).

## Chosen
- `ticketSeats` replaces `waitingSteps`. A lead with no agent seat is `next` (seat waiting) or `left`.
  A seat held while the log says gates or check means the checks are over: the reviewer's turn.
- Logistics is not counted for a run whose open tickets all wait ("nobody works").
- `orchestrator/lib/skills.mjs` finds the skill file (personal, project root and current folder, added repo, plugin); hook matcher adds `Skill`.
- The transcript reader shows a running forked skill as a helper (unanswered `Skill` call plus its own agent file).
- Screen: a waiting card shows the next role dimmed with the word "next"; the ticket screen lists it under "Next".

## Removed or simplified
`waitingSteps` (replaced by `ticketSeats`); the hand-written crew sort becomes one rank table.

## Files
crew.mjs, workforce.mjs, data.mjs, transcript.mjs, index.html, workers.mjs, agents.mjs, arena.mjs, skills.mjs,
helper-hook.mjs, hooks.json, tests, a browser flow, orchestrator/README.md, docs/05-unverified.md.

## Risks
A skill file the hook cannot find (built into Claude Code, say) is not counted; the README will say so.
