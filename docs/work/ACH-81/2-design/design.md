# ACH-81 design: records in one folder

## Found
- The decision log is read at git refs (`logAt`): releases use it to know which tickets a commit holds.
- A merge removes `tickets/ready/<id>.md`, squashed or local, so history can answer that without the log.
- Alert files are state: a file that exists is posted once as down, a removed one as back up. Flapping spams.
- Picked up twice. The first build lacked history rules for unmoved projects. A review of the second found a late
  reject deleting the only copy of a record, and five smaller faults; all have a test now.

## Shapes considered
1. Point the path of `docs/ADR.md` at the folder. Rejected: a ref cannot read a folder, and a read can hang.
2. Keep writing the repository and copy it over. Rejected: the ticket forbids a second copy.
3. Chosen. History says which tickets a commit holds; the folder holds the words. Writes queue in an outbox.

## Chosen
- "Moved" is per project, one mark in the clone's own git config, set only by `move-records`. A project without
  it behaves as before.
- `sensors/lib/notes-io.mjs` is the only code that touches the folder, as a child process with a time limit.
- `sensors/lib/notes.mjs` owns the outbox and the alerts: one for the folder, one per project for a missing log,
  one per project for a record that was not saved.
- A record leaves the outbox only after its save, and is dropped only while its ticket is not on the base branch.
- A moved project's `logAt` is the log at that ref plus what history closed. Release notes use the folder's words.
- Folder away: no new ticket (except `Breaking: yes` or one already started) and no release; a running ticket
  waits before the docs writer and before the reviewer.

## Removed or simplified
- Mission control's second way of starting `decide` and of raising the folder alert: both are one function now
  (`mission-control/lib/decide.mjs`, `told` in `notes.mjs`); three helpers and two imports left `worker.mjs`.
- `composeEntry` re-export in `closing.mjs`, the extra history check in `reopen`, an inline copy of `dropBranch`.
- The old log code stays: projects that have not moved still need it.
## Files
`sensors/lib/{log,notes,notes-io}.mjs`, `orchestrator/lib/{closing,pipeline,release,decisions,move,alerts}.mjs`,
`orchestrator/orchestrator.mjs`, `mission-control/lib/{data,recent,watcher,worker,decide}.mjs`, the setup and
orchestrator guides, `orchestrator/test/notes.test.mjs`, `docs/05-unverified.md`.

## Risks
- A lost record: the old place goes only after every old line and new file reads back.
- An unplugged disk leaves an empty mount path: code never creates the folder, and an empty one counts as away.
- A fresh clone has no mark: it would start a log in the repository again. The move command can be run again.
