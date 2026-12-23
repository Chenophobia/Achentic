# Verdict on ACH-47

The goal is a repository whose guides describe Achentic as it works today, with leftover files and unused code gone and no change in behaviour. The branch does that. I found three small points, and none of them blocks the merge.

## What I ran

- **Gates:** `sh scripts/gates.sh` exited 0, with 480 tests passing and 0 failing.
- **Project check:** I read the orchestrator's run of it, because Chrome cannot start in this sandbox. It shows 50 flows passed and exit 0, and it is dated after the last commit.
- **Mission control on port 7171, against the demo home:**
  - The served page is byte-identical to the file.
  - All eleven roles the README names appear.
  - Try again on a blocked ticket was accepted and wrote the decision file.
  - `merge` and `reject` are still accepted by the server, as the README now says. An unknown action got 400, and a decision on a merged ticket got 409.
- **Unused code:** `knip` in a temporary clone reported 10 unused exports on `master` and none on the branch. A separate search of the page found no unused colour, class, keyframe or function.
- **The new guide test, on inputs the author did not use:**
  - It caught links to a removed guide, a missing image, a reference-style link, a link with an anchor, and a link in the open-questions table.
  - It caught a made-up setting, and `ACHENTIC_PORT`, which is only ever set.
  - Deleting `docs/08-phases.md` was reported in all three guides that link to it.
  - Renaming a setting in the code was reported at both README lines that name it.
  - It ignored the dated log and `tickets/`, as asked.
- **Other commands:** `setup/status.sh` works. The orchestrator refuses its own checkout, as `setup/SETUP.md` says. Ticket keys come out as documented (`NOT-1`, `MA-1`, `ACH-1`).
- **Guides against code:** I compared the guides' main claims with the launchers, the pipeline, the decisions code, the server and the page. I also checked every link to a heading by eye.

## What I found

1. **First run from the setup guide can fail.** `setup/SETUP.md:41` redirects output to `~/.achentic/<name>/run-….log`, and the same bullet now also covers a project's first run. Neither `new-project.sh` nor `run-tickets.sh` creates that folder. I confirmed that the shell stops with "No such file or directory" when the folder is missing. The command is older than this ticket, and someone who did level 1 with that project already has the folder. Adding a `mkdir -p` would fix it.
2. **A true sentence was dropped.** Mission control's README no longer says that a short notice appears when something starts needing you. The page still does this (`checkNeedsNotice`, `index.html:1370`).
3. **Four unused parameters remain.** They are in `server.mjs:73`, `alerts.mjs:639`, `notify.mjs:1` and `pipeline.mjs:601`. The ticket asks only about functions, constants and exports, so this does not break it. The author removed the same kind of leftover from `story()`.

**Notes against the code:** the design note and build report match what I measured, including the removed files, the eleven exports, the line counts I checked and the test totals. The last commit named for the removed files, `3014e46`, does hold them.

**Duplication:** the new test resembles the link check in `template/scripts/check-docs.mjs`. That script only runs with a documentation standard this repository does not have, and it knows nothing about settings, so I don't count it as a duplicate.

**Escape hatches:** the change adds none.

## What I could not check

- I did not drive the page in a browser myself.
- I did not run `install-services.sh`, `new-project.sh` or `run-tickets.sh`; the session required an approval nobody was there to give. I read them instead.
- I did not run anything that needs Claude, GitHub, Docker or `sudo`.
- I took the ticket's word for the owner's figures: more than 40 own tickets, 23 for the app, unattended since 2026-12-18.

I removed my temporary files. The working tree is clean and nothing listens on ports 7170 to 7179. The sandbox blocks `ps`, so the port check and the stopped background task are my evidence that no process is left.

CHECK done-check 1: PASS - My search of the guides found none of the listed outdated statements, and the main claims I compared with the code hold.
CHECK done-check 2: PASS - The front page is 68 lines, covers what Achentic is, its state, how to start and every guide, and links to the record instead of repeating it.
CHECK done-check 3: PASS - The three duplicate guides are gone, nothing links to them, and the parts still true are on the pages that own the subject.
CHECK done-check 4: PASS - The table holds five open rows, and the only old log line changed is the link to a removed file, now plain text.
CHECK done-check 5: PASS - The report lists which commands were run and which were only read, with reasons, and those I ran behaved as described.
CHECK done-check 6: PASS - All the listed files are gone, no page links to them, and the commit the report names holds them.
CHECK done-check 7: PASS - All the folders and the sensors' installer that had to stay are present, with only the agent-user README edited among them.
CHECK done-check 8: PASS - An unused-code scan found 10 unused exports before and none after, and the page has no unused style rule or colour.
CHECK done-check 9: PASS - All 480 tests pass and no existing test file changed; only a test helper lost two unneeded export words.
CHECK done-check 10: PASS - The new test named file and line for the wrong links and unread settings I planted, and passes on the repository.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ignore directive or other escape hatch.
CHECK comments: PASS - The no-comments gate passes and the diff adds no comment to any JavaScript file.
CHECK subtract: PASS - Three guides, two decks and a PDF, the deck scripts, the research files, the second scheduler and the unused code were removed, about 3,250 lines against 480 added.
CHECK lean: PASS - The one new code file repeats nothing usable here, and the scan finds no dead export, function or style left behind.
CHECK notes: PASS - The design note and build report match the diff, the line counts I checked, the export count and the test totals.
CHECK docs: N/A - The repository has no scripts/docs-standard.json, so this check does not apply.

VERDICT: PASS+NOTES
