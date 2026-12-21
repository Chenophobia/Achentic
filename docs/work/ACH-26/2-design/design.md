# ACH-26 design

## Found
`notify()` (`orchestrator/lib/notify.mjs`) both logs and posts to Discord; it is called from ~25 sites across `orchestrator/lib/{pipeline,decisions,arena}.mjs`, `sensors/lib/{verify-live,errors}.mjs` and `intake/lib/issues.mjs`, each threading `config.discordUrl` through. `mission-control/lib/data.mjs` already has `repoTitle(repo, fallback)` (reads `remote.origin.url`) — exactly "the project's GitHub name mission control shows." `fake-gh.mjs`'s `pr list` only filters by `--head`; it has no `--base`/merged-listing support and no `mergeCommit`/`mergedAt` fields. Ticket status `blocked` carries `reason` + `attempts`; status `merged` (local or via PR) is irrelevant to the new Merged message, which is driven entirely by GitHub.

## Shape chosen
One new long-running CLI, `orchestrator/alerts.mjs` (`--once` for one pass), backed by `orchestrator/lib/alerts.mjs`. One pass (`runOnce(config)`) loads one JSON store (`ACHENTIC_NOTIFY_SEEN`), checks blocked tickets, polls GitHub (gated to every 5 min via a stored timestamp), polls each project's Uptime Kuma status page, reads `<home>/alerts/*.txt`, posts what crossed a threshold, saves the store. Dedup keys: blocked `"<app>:<id>:<sha1(reason)>"` (permanent, once posted never again for that exact reason); merged `"<repoKey>:<prNumber>"`; uptime/alert-file keyed by monitor/file with a pending counter (streak) plus a posted flag. First pass with no store seeds every current condition as already-posted/established and posts nothing — satisfies the baseline rule once.

Message building is one function per kind (`blockedMessage`, `mergedMessage`, `downMessage`, `backUpMessage`) returning the exact literal layout from the ticket's four examples (verified against them, not the looser prose). A single `post(config, content)` sends to Discord or logs, shared by all four — this is the one and only poster in the repository.

Alert files are produced by a tiny shared helper, `orchestrator/lib/alertfiles.mjs` (`writeAlert`/`clearAlert`, both taking `state` so they land under `dirname(state.dir)/alerts/`), reused by `sensors/lib/verify-live.mjs` (ticket-cap/busy paths) and `sensors/lib/errors.mjs` (tracker-down/cap paths) in place of their `notify()` calls for exactly those cases; "unreachable" stays on `notify()`'s log line, per the ticket's note that 4a owns it.

## Removed or simplified
- The Discord `fetch` and `config.discordUrl` branch come out of `notify()`; it becomes a one-line logger.
- `discordUrl` wiring deleted from `orchestrator/orchestrator.mjs`, `sensors/verify-live.mjs`, `sensors/errors.mjs`, `intake/issues.mjs` (their CLI entrypoints) and from `intake/test/issues.test.mjs`'s config and its now-pointless fake Discord server.
- `repoTitle` moves from `mission-control/lib/data.mjs` into `orchestrator/lib/proc.mjs` (beside `git`); mission-control imports it instead of keeping its own copy — one definition instead of two.
- `notify()`'s call sites are left untouched (still pass `config`): rewriting ~25 call sites to drop a parameter is a mechanical diff with no behaviour change and real review cost; not worth it here.

## Files touched
New: `orchestrator/alerts.mjs`, `orchestrator/lib/alerts.mjs`, `orchestrator/lib/alertfiles.mjs`, `orchestrator/test/alerts.test.mjs`.
Edited: `orchestrator/lib/notify.mjs`, `orchestrator/lib/proc.mjs`, `orchestrator/orchestrator.mjs`, `sensors/verify-live.mjs`, `sensors/errors.mjs`, `sensors/lib/verify-live.mjs`, `sensors/lib/errors.mjs`, `intake/issues.mjs`, `mission-control/lib/data.mjs`, `orchestrator/test/fake-gh.mjs`, `orchestrator/test/notify.test.mjs`, `intake/test/issues.test.mjs`, five READMEs + `setup/SETUP.md`.

## Risks
Discord's exact column widths/truncation points are mine to pick (the ticket gives four worked examples, not a byte-level spec) — documented inline, tested against those four examples literally. GitHub merged-PR polling needs `fake-gh.mjs` to grow merged-listing + `mergeCommit`/`mergedAt`; real `gh`'s field names are assumed, not checked against a live account. The 5-minute/1-minute/10-minute cadences are driven by an injectable `now()` in tests, not real timers.
