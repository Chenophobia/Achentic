# ACH-58 design

## Found
- The Discord watcher makes a release per merged PR (`createVersions`), follows it until the app runs it, and posts Merged only for projects without `live.json`.
- A merged ticket is already visible in git: its decision log entry or verdict file. `ticket set at B minus set at A` answers "what is new" without bookkeeping.
- The running-copy script fast-forwards to the default branch; the keeper runs it through `AFTER`.

## Shapes considered
1. A release ledger file that lists each ticket's state. Rejected: a second truth beside git, and it breaks when lost.
2. GitHub releases as the version list. Rejected: local-only projects have none.
3. Chosen: version tags are the versions; what waits is the set difference between the last version's commit and the base tip. A small `releases.json` records only what git cannot: which version is live, which failed, and what the watcher has to announce.
- `--only`: cherry-pick the tickets' first-parent commits onto the live commit in a detached checkout. The tag is on that side commit, so the next full release leaves them out by the same set difference. The decision log and changelog are rebuilt, never merged by hand.
- Cards: the release command writes the record, the watcher posts it (it stays the only thing that posts).
- "On GitHub": GitHub origin that has the base branch, unless `live.json` says `"push": false`.
- A failed or unfinished release is not "the last version": its changes still wait. The number still counts on from the highest tag.
- Agents: their environment is marked; a marked release only works on a project in the temp folder (stand-ins).
- Achentic is recognised by holding the running-copy script.

## Removed or simplified
- Version per merge: `createVersions`, `seedVersions`, `checkVersions`, `checkVersionsUp`, release list and compare calls, version levels and type labels, the "waiting" memory.
- Watcher special case that hid Merged cards in `live.json` projects.
- Keeper `AFTER` / `night-by-hand` hook (only used to move the running copy) and the script's default-branch logic.
- `version` kept in ticket state; mission control reads the log entry.

## Files
- `orchestrator/lib/versions.mjs` (rewritten), new `lib/release.mjs`, `lib/alerts.mjs`, `orchestrator.mjs`, `lib/closing.mjs`, `lib/agents.mjs`
- `sensors/lib/{log,tickets}.mjs`, `mission-control/{lib/data,lib/recent}.mjs`, `public/index.html`, demo home, flows
- `setup/bin/{update-running-copy,keep-tickets-running}.sh`, ticket templates, READMEs, SETUP.md, tests

## Risks
- A release touches GitHub and a live app: unknown flags are refused, a broken `live.json` stops the release, and nothing is tagged before the backup succeeds.
- Going back to a version older than this change restores the old script and orchestrator, which have no release command (documented).
