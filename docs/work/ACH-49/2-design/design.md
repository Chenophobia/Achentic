# ACH-49 design

## Found
- Merges reach the watcher two ways: `checkMerged` (apps without live.json, extra repos) and `createVersions` (live apps). Blocked tickets pass `checkBlocked` after the grace time. All in orchestrator/lib/alerts.mjs.
- An installed watcher is already `initialized`, so helpers need their own first-pass marker.
- `run()` in proc.mjs has no stdin; `ant beta:sessions create` needs it.
- mission-control/lib/data.mjs `tickets()` already gives every fact step 15 lists. The gates cover only the four code folders.

## Shapes considered
1. The watcher calls a helper itself without awaiting: a hang keeps a `--once` pass alive and shares its failures.
2. The watcher writes a queue and a second service drains it: a new service, which step 13 forbids.
3. Chosen: the watcher marks each event seen, saves, then starts one detached `helpers.mjs wake`. Helpers queue on one lock. A lost event is not made up, as step 10 wants.

## Chosen data
- A helper is its file: slug, name, description, model, wakes. It uses `web` only when a web tool is switched on in the file, else `closed`.
- Under <home>/helpers/: apply/ (copies and ant's lock file), synced.json (hashes), answers/<slug>.jsonl, spend.json (cents per day, budget reserved before a run, corrected after).
- Watcher: `seen.woke` {eventKey: true}; absent means remember only.
- finished(home): one git log per app over verdict files on the base branch, plus merged state entries. Feeds /api/recent and the message.

## Files
orchestrator/helpers.mjs, orchestrator/lib/{helpers,helper-message}.mjs, orchestrator/lib/{alerts,proc,agents}.mjs,
mission-control/{server.mjs,lib/recent.mjs}, tests, helpers/{agents,environments,briefing.md,README.md}, setup/{SETUP.md,doctor.sh}, READMEs, docs/05-unverified.md.

## Removed or simplified
- The two copies of `gh pr list --state merged` in alerts.mjs become one `mergedPulls`.
- No new spawn, lock, log or ticket-fact code: reuse `run()`, `openState()`, `tickets()` and the alerts' plain sentence.

## Risks
- Anthropic's side is untried: status and stop_reason handling follows the ticket's notes.
- The scrubber works by patterns; a private thing in an unforeseen spelling would pass.
