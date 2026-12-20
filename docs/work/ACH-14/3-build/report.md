# ACH-14 report

## What changed and why
`GET /api/apps/<project>/tickets/<id>/log?run=&after=` returns a ticket's steps as `{ at, who, text }`, oldest first, capped at 200 (`mission-control/server.mjs`, `lib/data.mjs`'s `ticketLog`). `who` is the lead's role word, a helper's description, or `"orchestrator"` for an orchestrator log line; `text` never carries a tool's output and is cut to 160 chars (`lib/transcript.mjs`'s `sessionSteps`, built from tool-use inputs and the agent's own said-text). `now()` gets each running ticket's last five steps for Overview. The ticket panel grew a Live section (`#dlive`) that does a one-shot fetch on open then polls `?after=<cursor>` every 3s only while open and `status === "building"`, auto-scrolls unless the person scrolled up (then a Jump-to-newest button appears), and each finished run card gets a Show log button (`run=role:attempt`, one fetch, no polling). Overview's Activity shows each running ticket's crew and last five steps and opens its panel's Live section on click. 390px CSS clamps a step to two lines.

## Removed or simplified
Per the design: `liveRole(stage)` replaces a map that `data.mjs` would otherwise have re-derived from `crew.mjs`'s `LIVE_ROLES`. `transcript.mjs`'s existing `liveAction`/`summarise().last` stayed untouched; it serves the compact one-line badges, a different job from the full log. One shared step-list renderer (`stepList`/`stepRow`, `memberRow`) is used by the Live section, Show log and Activity, instead of three copies.

## Bug found and fixed during review
`sessionSteps` originally re-parsed a session's whole `.jsonl` on every call. The ticket's own "Known" section says the 3s poll "must not parse a whole record each time," mirroring how `activity()` already caches. I added `stepsIn()`'s mtime+size-keyed cache in `transcript.mjs`, with a test proving a cached file still picks up an appended step and that `who` can differ per call against the same cached parse.

## How I proved it
`node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` — 240 pass. `sh scripts/gates.sh` exits 0. Done-check coverage: 1 and 2 by `data.test.mjs`/`mission-control.test.mjs`/`transcript.test.mjs` (shape, 160-cut, cap, tool-output-never-leaks); 7 by `data.test.mjs`'s "two tickets built at once never show each other's steps" (LJA-7 vs LJA-9); 8 by `data.test.mjs`'s missing-session and unknown-run fallback tests. 3, 4, 5, 6 and 9 are written as a new `live-log` browser flow (`tools/verify/flows.mjs`, plus an `appendLiveStep` fixture hook in `drive.mjs` that injects a step into LJA-7's live session to prove the 3s poll, not just that it doesn't duplicate) but I could not run it — headless Chrome cannot start in this sandbox. I read the flow against the real selectors twice and against the demo fixture's actual data (LJA-7's live session and subagent description, LJA-2's finished `builder:1` run) rather than guessing at them.

## Gate failures and how I resolved them
The orchestrator sent attempt 1 back twice, both times only for a missing `docs/work/ACH-14/3-build/report.md` (the branch check, not a code finding) — attempt 1 landed only the backend+tests, attempt 2 landed the UI, each before this note existed. No other gate failed. `sh scripts/gates.sh` here only runs the no-comments and test gates (`scripts/gates.sh`); both pass.

## What I could not verify
The `live-log` browser flow, and therefore the UI behavior in a real browser (polling cadence, scroll-stick, Jump to newest, Show log's DOM, Activity's click-through, 390px layout) — the orchestrator runs it next; its output lands in `.verify-evidence/orchestrator-drive.txt`.
