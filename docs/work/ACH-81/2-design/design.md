# ACH-81 design: records in one folder

## Found
- The decision log is read at git refs (`logAt`): releases use it to know which tickets a commit holds.
- A merge removes `tickets/ready/<id>.md`, squashed or local, so history can answer that without the log.
- Alert files are posted as they are, and one that comes and goes is posted each time.
- The verdict: a note named after a ticket line put a key into an alert, and one queue read of a moved project
  started 1,028 git processes (one lookup per finished ticket, again for every waiting ticket).

## Shapes considered
1. Point the path of `docs/ADR.md` at the folder. Rejected: a ref cannot read a folder, and a read can hang.
2. Keep writing the repository and copy it over. Rejected: the ticket forbids a second copy.
3. Chosen. History says which tickets a commit holds; the folder holds the words. Writes queue in an outbox.

## Chosen
- "Moved" is per project, one mark in the clone's own git config, set only by `move-records`.
- `sensors/lib/notes-io.mjs` alone touches the folder, as a child process with a time limit.
- `sensors/lib/notes.mjs` owns the outbox and the alerts. A record leaves the outbox only after its save.
- A ticket's `Epic:` or `Feature:` line becomes a name only when it is short and does not look like a key.
- History is read once: old ticket texts come in one `git cat-file --batch`, and a moved project's log is kept
  until a ref changes. Projects that have not moved read as before.
- A second move never rewrites what the folder says. A log line no entry keeps stops the move before it writes.
- Folder away: no new ticket (except breaking or already started) and no release; running tickets wait.

## Removed or simplified
- Mission control's second way of starting `decide` and of raising the folder alert; three helpers in `worker.mjs`.
- `read` and two hand-written JSON reads (now `readText`, `readJson`), per-ticket history lookups, a save flag.
- The `composeEntry` re-export, an extra history check in `reopen`, an inline copy of `dropBranch`.

## Files
`sensors/lib/{log,notes,notes-io,keys}.mjs`, `orchestrator/lib/{closing,pipeline,release,decisions,move,alerts,kept,proc}.mjs`,
`orchestrator.mjs`, `mission-control/lib/{data,recent,watcher,worker,decide}.mjs`, guides, tests, run log.

## Risks
- A lost record: the old place goes only after every old line and new file reads back.
- A key of an unknown shape gets in. The machine's own keys are also compared by value.
- A fresh clone has no mark: it would start a log in the repository again. The move command can be run again.
