# Verdict on ACH-53: tickets built side by side merge by themselves

**Goal:** two tickets built at the same time both merge without help, and a pull request that cannot merge is never left waiting silently. This holds. I found three edge faults and one inaccuracy in the design note; none of them breaks the ticket's purpose.

## What I ran
- **Gates:** `sh scripts/gates.sh` exits 0, with 609 of 609 tests passing.
- **Project check:** I read the orchestrator's run, because Chrome cannot start in my sandbox. It shows 53 of 53 flows passed and is newer than the last commit. I also looked at three of its pictures.
- **My own runs:** I drove the real command `orchestrator.mjs run --all` in a throwaway copy, against my own GitHub stand-in. It works out conflicts from the real branches, starts no checks during a conflict, and squash-merges by itself. I only shortened the 30-second look to 0.7 seconds.
- **Behaviours switched off:** I switched off nine pieces of behaviour covering steps 1, 2, 4, 5, 6, 9 and 10. Each time a test for that step failed.
- **Changelog join:** 4,000 random well-formed changelogs were joined, and every line ended up once in its own section.

## What held
- Three tickets built side by side all merged with 6 agent calls, so no builder was called back. The decision log and changelog were complete.
- A commit made on GitHub during a build was in the clone and in the waiting branch within one look.
- A conflict in the changelog only was named, then blocked after the limit without calling a builder.
- "No checks have started" appeared after the limit and cleared when checks began.
- A pull request that merged on GitHub while its gates were being repeated was still settled correctly.

## Findings (none blocks the merge)
1. **A changelog line can vanish silently.**
   - If a ticket writes its line under a second `### Added` heading above the existing one, `addedTo` in `closing.mjs` keeps only the last section with that name.
   - In a full run both tickets merged, ticket two's line was gone from `main`, and nothing in the log said so. On `master` the same ticket went back to its builder.
   - Projects with the documentation standard are protected, because their check rejects the doubled heading (I ran it). Other projects with a changelog are not.
   - Fix: do not join when a section name appears twice.
2. **A false "the run cannot clear it".**
   - If another pull request merges between a look's fetch and its question to GitHub, the log says the run cannot clear the conflict and names no files. The next look clears it.
   - It appeared in two of my four side-by-side runs where no source file clashed. My stand-in makes this timing far more likely than real GitHub does.
3. **A wrong reason after a failed push.** When the gates had run again and only the push failed, the later successful push was logged as "gates and check skipped, main brought only decision log…". In fact the gates had run and a source file had arrived.
4. **The design note overstates one clean-up.** It says three copies of the ancestor test became one, but the one at `pipeline.mjs:356` is still there. It also counts two copies of the setup line, where `master` had one.

## What I could not check
- Real GitHub: how late it reports a conflict, whether the automatic merge survives the run's push, and what an empty check list looks like.
- Linux, and a real builder.
- With one build at a time, the waiting branch is updated during the build, but the clone's own base only afterwards. The README and the report both say so.
- The sandbox refused the process list. Every process I started was waited for or stopped by its script, nothing listens on ports 7160 to 7169, my temporary files are removed, and the checkout is clean.

CHECK done-check 1: PASS - Three tickets built side by side all merged in a real run with no builder called back, and the decision log held each entry once, newest first.
CHECK done-check 2: PASS - Both changelog lines were there once in their own section in real runs and in 4,000 random well-formed cases; only a doubled heading loses a line (finding 1).
CHECK done-check 3: PASS - Two tickets that changed the same line sent the second back to its builder in my run, and the ticket's test confirms that the note names the file.
CHECK done-check 4: PASS - With two builds at a time, a commit made on GitHub was in the clone and the waiting branch within one look during the build, with one log line.
CHECK done-check 5: PASS - The test that settles the decision log's pull request during a build passes, and it fails when I switch that behaviour off.
CHECK done-check 6: PASS - Gates were skipped for record files and repeated when a source file came along in real runs, and the list of paths stands in one place; the reason is wrong only after a failed push (finding 3).
CHECK done-check 7: PASS - A conflict the run could not clear was logged once at its start with the file named and once at its end; a brief false line without files is possible (finding 2).
CHECK done-check 8: PASS - Mission control's data and the status command showed the conflict during a live run and dropped it afterwards, and the pictures show the full sentence on the wall and in the pop-up.
CHECK done-check 9: PASS - A changelog-only conflict was blocked with its reason after the limit without a builder in my run, and the test for a source file sent back after the limit passes.
CHECK done-check 10: PASS - A pull request without checks was named with its start time after the limit and cleared when checks began, and those with running or passed checks were never named.
CHECK done-check 11: PASS - The test for a single ticket shows no extra gates, push or log line, and my single-ticket runs added none before something else changed on GitHub.
CHECK done-check 12: PASS - Steps 1 to 10 have tests, those for 1, 2, 4, 6 and 10 failed when I switched the behaviour off, and they wait for events or use a set clock, though I could not run them on Linux.
CHECK done-check 13: PASS - The orchestrator README covers two tickets meeting, conflicts, when gates repeat, the new setting and what the owner sees, and SETUP.md lists the setting.
CHECK typing: N/A - The change is plain JavaScript, so there are no types, assertions or ignore marks to judge.
CHECK comments: PASS - A search of the added lines found no comment in JavaScript.
CHECK subtract: PASS - Switching the main checkout during updates, the second trip through opening the pull request, two copies of the ancestor test and a second branch lookup were removed.
CHECK lean: PASS - The new helpers are shared by their callers and I found no dead code; one older copy of the ancestor test in the pipeline could also have used the new helper.
CHECK notes: PASS - The design note and report match the code and list their own gaps; the only error is the overstated count of removed copies (finding 4).
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: Tickets built side by side now merge one after the other by themselves, because the run joins their decision log entries and changelog lines instead of calling a builder.
DECIDED: The build machine repeats its tests on a waiting pull request only when something arrived that can change the result, not for log, changelog or ticket files.
DECIDED: A pull request that is stuck is named in the log and in mission control, and a conflict that lasts longer than ten minutes goes back to its builder or is blocked with the reason.

VERDICT: PASS+NOTES
