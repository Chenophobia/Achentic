# Verdict on ACH-66

**Goal:** a ticket is on the board, with its number, within a minute of being filed, however it was filed, and no two tickets share a number.

The change does this in every run I could make or read. I found nothing that breaks a done-check, but there are small notes and one real gap in my own testing.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0 with `gates: ok`: 802 tests, 0 failed.
- **The ticket's own tests:** I reran `filed.test.mjs` on its own, and all 14 passed. They use real git repositories, the real server code over HTTP and a real `orchestrator.mjs run`; only GitHub is a stand-in.
- **Project check:** I read the orchestrator's run of `drive.mjs all`, because Chrome cannot start here. All 65 flows passed, and the run is newer than the last commit. The `filed` flow drove the real server at three widths.
- **Pictures:** I looked at the card at computer and phone width, and at the pop-up at phone width. Number, title, waiting mark, link, clash warning and ticket text are all there and readable.
- **Merge with master:** master has moved on since this branch, and a trial merge has no conflicts.

## What I found
1. **The last review's main finding is fixed.** A failed `git fetch` now records "it cannot be fetched from GitHub". The new test takes the whole remote away; a fetch that fails on its own takes the same path in the code, but nobody has run that case.
2. **Pages no longer share a thread with the watcher.** A test with a git that sleeps five seconds shows the server's own thread stays free.
3. **Small duplication.**
   - In `mission-control/public/index.html`, the new `prLink` is the same link markup that `prLine`, the line above it, still writes out itself. `prLine` should call it.
   - `bringIn` in `filed.mjs` repeats the short merge-or-abort step from `publish.mjs`.
4. **The orchestrator's own page is behind.** `orchestrator/README.md` does not say that a run now brings merged filings into the copy when it starts, or that inbox numbers count open pull requests. `mission-control/README.md` covers the numbering, but not the step at the start of a run.
5. **The design note's record format is out of date.** It lists a `state` field. The code stores `merged`, `pr` and `stuck` instead.
6. **Limits the report admits, which I agree with.**
   - "Within a minute" can run a few seconds over.
   - A pull request opened less than a minute before the inbox is numbered can still get the same number. The board then says so.

## What I could not check
- **My own attempts to break it:** I wrote a timed run of the real server and seven edge cases, but none of them ran. The session refused the script, saving it to the temp folder, and the shell setup, and nobody was there to approve. So I have no new break attempts, and the 60-second rhythm was never timed on a running server.
- **Real GitHub:** neither the author nor I asked it. After release, open a pull request that adds a ticket and watch the board for a minute.
- **A run building the merged ticket to the end:** the test proves the run puts the file in the queue, not that it then builds it.
- **Leftovers:** nothing listens on ports 7170 to 7179, all my commands ran in the foreground and ended, my temp folder is removed, and the repository is unchanged. I did not list all processes.

No pstack principles are cited, as I did not open their pages.

CHECK done-check 1: PASS - The orchestrator's run on the real server showed the card in Plan with number, title, waiting mark and link, and a test showed GitHub is asked again after 60 seconds, so the worst case is a few seconds over a minute.
CHECK done-check 2: PASS - The phone picture from the live run shows the ticket's text in the pop-up while its pull request is open.
CHECK done-check 3: PASS - The rerun tests showed one queued card before and after the merge, the file brought into the copy by the watcher alone, and a run bringing it in at its start, though no run was seen building it to the end.
CHECK done-check 4: PASS - The rerun test showed the card gone at the first check after the pull request was closed.
CHECK done-check 5: PASS - The rerun tests numbered an inbox ticket past an open pull request in a real run, and the live pictures show the clash on both cards, with an admitted gap of under a minute.
CHECK done-check 6: PASS - The rerun test counted one question to GitHub while ten pages asked, and the asking runs on a thread of its own.
CHECK done-check 7: PASS - The rerun test over HTTP kept the card, returned the banner text that tickets may be missing, and cleared it when GitHub answered again.
CHECK done-check 8: PASS - The rerun tests showed a view-only watcher showing the ticket without touching the copy, and a project not on GitHub never being asked about.
CHECK done-check 9: PASS - The rerun test showed an inbox file on the board with its forecast number straight after it was written, and the inbox is still read on each request.
CHECK typing: PASS - The change is plain JavaScript and the diff adds no type escape of any kind.
CHECK comments: PASS - A search of the added JavaScript lines found no comment.
CHECK subtract: PASS - The two copies of inboxEntries in data.mjs and pipeline.mjs were replaced by one in sensors/lib/tickets.mjs.
CHECK lean: PASS - Levelling reuses levelBase and mergeKeepingLog and I found no dead code, with only a one-line link helper and a short merge-or-abort step repeated, both noted above.
CHECK notes: PASS - The design note and report describe what the code does and state its limits, except for the outdated field names of the saved record in the design note.
CHECK docs: N/A - The repository has no scripts/docs-standard.json, though orchestrator/README.md should mention the new step at the start of a run.

DECIDED: A ticket filed by pull request appears on the board about a minute after the pull request is opened, and becomes an ordinary queued ticket by itself once that is merged.
DECIDED: Mission control asks GitHub at most once a minute for each project, however many pages are open, and ignores pull requests from strangers' copies of the repository.
DECIDED: New ticket numbers count the tickets in open pull requests, and if two still get the same number the board says so on the cards and under Needs you.

VERDICT: PASS+NOTES
