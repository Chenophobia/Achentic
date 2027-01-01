# ACH-81 build report

## What changed and why
- `ACHENTIC_NOTES` plus `move-records` move a project's decision log, ticket descriptions and release notes into
  one folder with its own Git history beside it. A project not moved behaves as before.
- Every touch of the folder is a child process with a time limit. Without it no new ticket or release starts,
  running tickets wait before the docs writer and reviewer, and breaking tickets go through and are written later.
- Which tickets a commit holds now comes from Git history; the words come from the folder.
- Fixed after review: a late reject deleted a record, a run could end while tickets waited, a renamed folder
  took no writes, alerts would have flapped, and hand edits could be overwritten.
- Merged `master` twice (ACH-78, then ACH-77). Removed a leftover `tickets/ready/ACH-78.md` to match `master`.

## Removed or simplified
- One way to start `decide` from mission control (`lib/decide.mjs`), one function that raises folder alerts.
  Also gone: the `composeEntry` re-export, an extra history check, an inline copy of `dropBranch`.

## Proof, by done-check (tests in `orchestrator/test/notes.test.mjs`)
1, 2: "a finished ticket is written to the folder with links...", "mission control reads the log...".
3: "moving a project shows every change first..."; on a clone of this repository, 76 of 76 entries, no line lost.
4: "without the folder...", "a breaking ticket still goes through...", "a running ticket waits...".
5: the first test and "an edit made by hand...". 6: "a key is refused...".
7: "a project that has not moved...". 8: "a folder that never answers...". 9: all use temporary folders.
- Last runs, all green: notes, release, log, ship, orchestrator, decisions, review, alerts, docs, kept, guides,
  private-names, parallel, workers, stop, waits; mission control's mission-control, data, recent, filed, done,
  waiting. Some ran before the ACH-77 merge; the orchestrator runs them all again.
- `waits` and `stop`, the two named timing tests, passed. Browser: `ticket-popup` passes on the merged tree.

## Gate failures
- `sh scripts/gates.sh` not run, as instructed; its green output is the orchestrator's. My own test failures
  while fixing (a look read every note; a save error read as "folder gone") are fixed.

## Not verified
A real external disk, the macOS permission question, launchd services, a real GitHub squash merge, publish or
removal pull request, mission control writing a waiting record by itself (no test), every kind of key.

## For the owner
- `CLAUDE.md` still says `docs/ADR.md` holds the log. After a project moves that is wrong; it needs a direct PR.
- `~/.achentic/<app>/releases.json` stays: release and go-back read it. `CHANGELOG.md` stays in the repository.
- `release --back` works without the folder. A GitHub release keeps its own notes on GitHub.
- No page shows release notes or the mistake list, and a ticket's description is in the API only. No page added.
- No agent is told to read the folder yet; I took that to belong to ACH-84.
- ACH-57, ACH-75 and ACH-78 move with a log entry but no description (not in the history of `master`).
