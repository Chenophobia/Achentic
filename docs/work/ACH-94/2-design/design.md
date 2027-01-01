# ACH-94 design

## Found
- Nothing reads `Feature:` today (only `namedIn` for notes stubs). Merged ticket files are removed; the decision log is what stays.
- Live = `askLive(repo, home).commit` plus `ticketsAt`, versions = `versionTags` / `goodVersions`. No ticket-writing agent exists yet.
- Pages belong to a later ticket, so mission control gets data only.

## Shapes considered
1. A stored matrix updated at each merge and release. Rejected: a second truth that drifts and needs catching up after "go back".
2. Read each merged ticket's old text from git history. Rejected: slow, and fails when a ticket was added and removed in one squash.
3. Derive on read; the log entry keeps `Feature:` / `Removes feature:`. Chosen.

## Chosen
- `composeEntry` puts the two lines in the entry's free text (`more`), not the `Merged:` line: an older orchestrator keeps free text, but would drop an unknown field in that line.
- `orchestrator/lib/features.mjs`: ticket facts {id, title, feature, removes, change, stage: planned|building|merged|live, since} and a pure grouping.
- A feature is judged by its `Change: new` tickets (all tickets when it has none), so a later fix never takes a live feature back.
- Listed with no ticket = was there before = live. No versions (no development copy, no release record): merged is live.
- Removed when the removing ticket is merged; the log entry gives date, sentence (why) and `Removes feature:`.
- First list: `orchestrator.mjs features --repo x [--draft|--accept]`. A read-only agent (role `feature-lister`) replies with lines; code writes `<home>/features-draft.md`; the owner edits it; accept renames it to `features.md`.
- `GET /api/apps/<name>/features`. Ticket writers get the list from the command; both ticket templates say so.

## Removed or simplified
`namedIn` moves beside the other ticket header readers, so log and notes share it. Nothing else could go: no code did any part of this.

## Files
orchestrator/lib/features.mjs (new), orchestrator/roles/feature-lister.md (new), orchestrator/orchestrator.mjs, sensors/lib/{tickets,log,notes}.mjs,
orchestrator/lib/{move,closing}.mjs (import), mission-control/lib/worker.mjs, tickets/TEMPLATE.md, template/tickets/TEMPLATE.md, two test files,
effort.test.mjs (its list of role files gains one).

## Risks
- The agent's list quality cannot be checked here (no real run in the sandbox).
- Renaming a feature in the list does not rename it in old log entries.
