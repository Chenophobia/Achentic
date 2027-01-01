# ACH-81 design: records in one folder

## Found
- The decision log is read at git refs (`logAt`): releases use it to know which tickets a commit holds.
- A merge already removes `tickets/ready/<id>.md`, in a squash and in a local merge. History can answer that without the log.
- Alert files sit in `~/.achentic/alerts/` and are sent once. Mission control reads synchronously.
- Picked up: the first build's tests pass (10/10). Read against the done-checks, it still had these faults:
  history stood in for a missing log in projects that never moved (bring-over would then skip their records);
  a fix released alone left no trace of its ticket on the side branch; mission control raised a second alert
  under its own key; the GitHub "merged" alert still asked for `docs/ADR.md` of a moved project.

## Shapes considered
1. Point the path of `docs/ADR.md` at the folder. Rejected: a ref cannot read a folder, and a read can hang.
2. Keep writing the repository and copy it over. Rejected: the ticket forbids a second copy.
3. Chosen. History says which tickets a commit holds; the folder holds the words. Writes queue in an outbox.

## Chosen
- "Moved" is per project, one mark in the repository's own git config, set only by the move command. The log
  readers take a repository, so they can see it; a project without it behaves as before.
- `sensors/lib/notes-io.mjs` is the only code that touches the folder, as a child process with a time limit.
- `sensors/lib/notes.mjs`: outbox, ask the child, one alert key for everybody.
- A moved project's `logAt` is the log at that ref (old versions still have one) plus what history closed:
  a removed ticket file, or a merge subject (a replayed commit keeps it; a ticket filed only in the clone has
  no file on GitHub's branch). Release notes take their words from the folder.
- A moved project builds in own checkouts, so a breaking ticket can start while another one waits.
- Folder away: no new ticket (except `Breaking: yes` or one already started) and no release; a running
  ticket waits before the docs writer. `move-records` shows the plan; `--yes` writes, reads back, then removes.

## Removed or simplified
- Second alert path in mission control (`pageTold`, key `notes-page`) goes; one function tells.
- `composeEntry` re-export in `closing.mjs`, the extra history check in `reopen`, an inline copy of `dropBranch`.
- The old log code stays: projects that have not moved still need it.

## Files
`sensors/lib/{log,notes,notes-io}.mjs`, `orchestrator/lib/{closing,pipeline,release,decisions,move,alerts}.mjs`,
`orchestrator/orchestrator.mjs`, `mission-control/lib/{data,recent,watcher,worker}.mjs`, setup and orchestrator
guides, `orchestrator/test/notes.test.mjs`, `docs/05-unverified.md`.

## Risks
- A lost record: the old place goes only after every new file reads back; an outbox item only after its save.
- An unplugged disk leaves an empty mount path: code never creates the folder, and a moved project needs its `decisions.md`.
- A fresh clone has no mark: it would start a log in the repository again. The move command can be run again.
