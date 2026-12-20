# ACH-14 design

## Found
`mission-control/lib/transcript.mjs` parses a Claude session's `.jsonl` into tool uses, "said" text and subagent summaries, but only keeps the single latest action (`liveAction`). `lib/crew.mjs` already maps a run's role to a display name and a stage (`stageOf`, `LIVE_ROLES`, not exported). `lib/data.mjs` builds `tickets()`/`ticket()` from `runs.jsonl`, `orchestrator.log` (`mentions`) and session activity; `now()` feeds Overview's Activity with one line per running ticket. `server.mjs`'s `api()` only passes the pathname to handlers, no query string. `public/index.html` already polls `/api/overview` + per-app `tickets` every 5s and has a ticket panel with "Working on it now"; no per-step log view exists anywhere, and no 3s poll exists.

## Shapes considered
1. Stream every step live over SSE/WebSocket. Rejected: no existing push transport, and the done-check only asks for polling.
2. One log per run, keyed by session id only, no orchestrator lines. Rejected: loses the three-way "tool / said / orchestrator line" picture item 1 asks for, and can't explain a session that 404s (item 8).
3. **Chosen**: a `step = { at, who, text }` list, built by merging orchestrator log lines (`who: "orchestrator"`) with a run's own tool-use/said lines (`who`: role word or helper description). One function resolves which run is wanted (live run when no `run` id given, a named finished run otherwise) and falls back to orchestrator lines + a "record not found" line when no session matches.

## Files touched
- `mission-control/lib/transcript.mjs`: export `short`, add `sessionSteps(claudeHome, sessionId, who)`.
- `mission-control/lib/crew.mjs`: export `liveRole(stage)` (wraps existing `LIVE_ROLES`) so data.mjs doesn't duplicate the map.
- `mission-control/lib/data.mjs`: add `ticketLog(app, claudeHome, id, run, after)`, reuse it (sliced to 5) inside `now()`.
- `mission-control/server.mjs`: parse the query string once, add the `GET .../tickets/<id>/log` route.
- `mission-control/public/index.html`: a Live section in the ticket panel (3s poll while open and building, autoscroll-until-scrolled-up, Jump to newest), a "Show log" control per earlier run, last-5-steps + crew in Overview Activity, 390px CSS.
- `tools/verify/flows.mjs`: extend `ticket` (or add a flow) covering steps 3-6 against the demo fixture's live tickets (LJA-7, LJA-9 run together; LJA-8 has no session).
- New/updated tests under `mission-control/test/`.

## Risks
- Two tickets building at once must never cross-contaminate; reuse the existing per-ticket worktree-or-repo lookup `now()`/`crewFor` already rely on.
- `after` cursor compares ISO strings lexically like the rest of the codebase; ties within the same millisecond can be missed, accepted as consistent with existing sort conventions.
- The live demo fixture's `--live` mode is the only way to see real 3s polling end-to-end; browser flows can't run in this sandbox, so the orchestrator verifies them after.

## Removed or simplified
`liveAction`'s single-last-action computation stays (card/Overview badges use it for a compact one-liner, a different job from the full log); nothing there is duplicated by `sessionSteps`, which builds the superset list the log view needs. `LIVE_ROLES`'s role-for-stage mapping moves to one exported function instead of being re-derived in `data.mjs`, which is the one simplification this ticket's shape enables.
