# ACH-81 build report

## What changed and why
- `ACHENTIC_NOTES` plus `move-records` move a project's decision log, ticket descriptions and release notes into
  one folder with its own Git history beside it. A project not moved behaves as before.
- Every touch of the folder is a child process with a time limit. Without it no new ticket or release starts,
  running tickets wait, and breaking tickets go through and are written later.
## Fixed after the verdict
- Key in an alert: a note was named after a ticket's `Feature:` or `Epic:` line. Such a value now names a note only
  if it is short and not key-like. A very long one had also blocked the run and printed itself.
- Slow after a move: one queue read of this history started 1,028 git processes (7.0 s), now 6 (0.1 s), then 0.
  A whole ticket run: 533 processes, 11.6 s, against 484, 12.0 s not moved (one run each).
- A second move keeps what the folder says; a log line no entry keeps stops it before anything is written.
- More key shapes (checksums still saved); a save waits for another project's Git lock.
- `master` is merged in, through ACH-76.

## Removed or simplified
- One way to start `decide` from mission control, one function that raises folder alerts.
- `read` and two hand-written JSON reads (now `readText`, `readJson`), per-ticket history lookups.

## Proof (tests in `orchestrator/test/notes.test.mjs`, 39 of 39; the six for the verdict failed first)
- Done-checks 1, 2: "a finished ticket is written...", "mission control reads...". 3: "moving a project shows...".
- 4: "without the folder...", "a breaking ticket...", "a running ticket waits...". 5: "an edit made by hand...".
- 6: the "key" tests. 7: "a project that has not moved...". 8: "a folder that never answers...". 9: temp folders.
- Also green after the fixes: log, publish, kept, proc, guides, private-names, orchestrator, decisions, review,
  alerts, docs, limits, lock, sensors. Last green before them: release, ship, parallel, workers, stop, waits,
  mission control's files and the `ticket-popup` flow.

## Gate failures
- `sh scripts/gates.sh quick` is ok. The full round is left to the run, as instructed. One large group of test
  files passed the 10-minute shell limit on the busy machine; release tests were then not finished.

## Not verified
- A real external disk, the macOS question, launchd, real GitHub, stopping a moved project's run, unknown key shapes.
- A first move accepts an empty folder, so the setup guide now says to name a folder inside the disk.

## For the owner
- `CLAUDE.md` still says `docs/ADR.md` holds the log. After a project moves that is wrong; it needs a direct PR.
- `releases.json`, `CHANGELOG.md` and GitHub's release notes stay. No page was added.
- No agent is told to read the folder yet (ACH-84). ACH-57, ACH-75 and ACH-78 move without a description.
