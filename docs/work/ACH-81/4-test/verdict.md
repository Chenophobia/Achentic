# Verdict on ACH-81: your records are kept in one folder you choose

The goal is that records live in one folder the owner chose, and that nothing is lost when it can't be read. That holds: none of my runs lost or doubled a record. Two defects can trip the owner while setting the folder up. Both fail safely and have a simple way round.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0, with 991 of 991 tests passing.
- **Project check:** I can't start a browser here, so I read the orchestrator's run of `drive.mjs all`. It is newer than the last commit and shows 41 flows passed, exit 0.
- **The move, on a throwaway clone of this repository:**
  - The dry run changed nothing, and the real run did exactly what it had listed.
  - All 77 entries arrived, and none of the 360 old lines was missing.
  - The old log and the old release notes were removed only after that.
- **Mission control over HTTP:**
  - I took the folder away, brought it back, made it hang, and let it answer again.
  - Pages kept answering; the slowest overview during the hang took 21 ms.
  - There was one alert each time, and it cleared by itself. With nobody on a page, it took 59 s to appear.
- **Three tickets, with the project's log gone from the folder during the first review:**
  - The breaking ticket went through, the normal one waited, and a release was refused.
  - Once the log was back, the run finished by itself and each ticket was recorded once.
- **Other attempts to break it:**
  - 25 saves killed partway lost none of 12 records.
  - Two projects made 24 saves at the same time, and all arrived.
  - A crash between marking a project as moved and removing its log was repaired by running the move again.
  - A key in the old log stopped the move, and its value was never printed.

## What I found
1. **A slash at the end of the setting breaks a new folder** (`sensors/lib/notes.mjs:24`, `sensors/lib/notes-io.mjs:31-33`).
   - With `ACHENTIC_NOTES=…/Notes/`, the first move stops with "the folder cannot be written".
   - It leaves a hidden `.git` file that points at itself, so the same folder is still refused after the slash is removed.
   - Nothing is lost. The way round is to delete that file or use a fresh folder. Removing trailing slashes in `notesRoot` would fix it.
2. **The setup guide doesn't say that a path with a space needs quotes** (`setup/SETUP.md:107`).
   - Mac disks often have a space in their name. Written as the guide shows, `with-env.sh` exits 1, and every service starts through that script.
   - With quotes it works, and so does the move.
3. **The key check misses some common shapes** (`sensors/lib/keys.mjs:17`).
   - My made-up `aws_secret_access_key = …`, `Authorization: Bearer …`, `sk_live_…`, `GOCSPX-…` and a password inside a database address all passed as safe.
   - The README says unknown shapes can get in, and keys in this machine's settings are also compared by value.
4. **Small things in the code:**
   - Nothing ever sets `notesEveryMs` (`mission-control/lib/watcher.mjs:35`).
   - The same "is this ticket breaking" read is written twice (`orchestrator/lib/pipeline.mjs:274` and `:846`).
   - There is a stray double blank line in `closing.mjs`.
5. **The notes overstate what was removed.** `read`, the two JSON reads and the `composeEntry` re-export were only in this branch's own earlier drafts, never in `master`.
6. **Three pages name only `docs/ADR.md` as the log:** `CLAUDE.md`, `docs/00-crash-course.md:73` and `docs/08-phases.md:26`. That becomes wrong for a project once it moves. The report mentions only `CLAUDE.md`.

The change adds no type assertion or other escape hatch.

## What I could not check
- A real external disk, the macOS permission question, a real background service, and real GitHub pull requests.
- The `move-records` command line itself. This session refused commands that set `ACHENTIC_*` variables, so I called the functions behind it.
- `releases.json`, `CHANGELOG.md` and GitHub's release notes stay where they are, as the report says. I read `releases.json` as working data, not as a second copy.

I removed my throwaway files. The checkout is clean, and nothing is listening on ports 7320 to 7329.

**Principle used:** Prove It Works. I judged each done-check on real runs rather than on the author's tests alone.

CHECK done-check 1: PASS - In my run the log, ticket descriptions and release list were written to the chosen folder with links and none stayed in the repository, though a slash at the end of the setting breaks a new folder.
CHECK done-check 2: PASS - Mission control showed the entries and a ticket's description from the folder over HTTP, and the moved project no longer had or got a docs/ADR.md.
CHECK done-check 3: PASS - The dry run listed every change and changed nothing, and the real run removed the old place only after all 77 entries had arrived.
CHECK done-check 4: PASS - With the log gone there was one alert, no new normal ticket and no release, the breaking ticket went through, and every record arrived once afterwards; the running ticket's wait I saw only in the author's passing test.
CHECK done-check 5: PASS - The folder had its own Git history beside it on the same disk, and that history had no remote.
CHECK done-check 6: PASS - A key in the old log stopped the move with the name of the note and never the value, though some common key shapes are not recognised.
CHECK done-check 7: PASS - With no setting, a ticket run wrote its entry to docs/ADR.md in the repository as before.
CHECK done-check 8: PASS - With a folder that never answers, pages stayed fast and one alert said what to allow and where.
CHECK done-check 9: PASS - The tests make their own temporary folders, and all 991 passed in a sandbox that has no such disk.
CHECK typing: PASS - The diff is plain JavaScript and adds no type assertion, ts-ignore or ts-expect-error.
CHECK comments: PASS - The comment gate passed and the diff adds no comment to JavaScript.
CHECK subtract: PASS - Mission control's own start of decide and its helper functions became one shared function, and the existing pull request route for the log was widened instead of copied.
CHECK lean: PASS - I found no near-duplicate of older code and nothing left dead, only one option nobody sets and one line written twice.
CHECK notes: PASS - The design and report match what the code does in my runs, except that some items listed as removed existed only in the branch's own earlier drafts.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: Your records move to the folder you choose one project at a time, and only when you say so; until then nothing changes for a project.
DECIDED: While that folder cannot be reached, new tickets and releases wait and you get one alert, but a breaking bug is still fixed and its record is written when the folder is back.
DECIDED: The folder keeps its own history beside it on the same disk and is not sent anywhere, so a broken disk would still lose it until the backup is built.

VERDICT: PASS+NOTES
