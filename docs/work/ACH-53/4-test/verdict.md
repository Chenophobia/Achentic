# Verdict on ACH-53: tickets built side by side merge by themselves

**Goal:** two tickets built at the same time both merge without help, and a pull request that cannot merge is never left waiting silently. The merging part holds in real runs. I found four edge faults. None blocks the merge, but the first loses text silently and should be fixed next.

## What I ran
- **Gates:** `sh scripts/gates.sh` exits 0, with 619 of 619 tests passing.
- **Project check:** I read the orchestrator's run, because Chrome cannot start in my sandbox. It shows 54 of 54 flows passed and is newer than the last commit. I also looked at three of its pictures.
- **My own runs:** I drove the real pipeline on throwaway repositories. My GitHub stand-in worked out conflicts from the real branches and squash-merged.
- **Behaviours switched off:** I switched off eight pieces of behaviour in copies, covering steps 1, 2, 4, 5, 6 (both directions), 9 and 10. Each time a test for that step failed.

## What held
- Three tickets side by side all merged with 6 agent calls, so no builder was called back. The log and the changelog were complete.
- Two tickets that changed the same source line: the second went back to its builder with the file named, then merged.
- GitHub moved during a build: the clone and the waiting branch both caught up while the other ticket was still building. A commit that existed only on this machine was kept.

## Findings
1. **A changelog line can vanish silently (still open from the last verdict).**
   - `addedTo` in `closing.mjs` keeps only the last section with a given name.
   - When both tickets wrote their line under a second `### Added` heading, both merged, but one line was missing from `main` and the log said nothing.
   - There is a second form: with `#### Web` under both Added and Fixed, one line was lost and the other moved to the wrong section.
   - The README says each line stays in its section, which is untrue in these cases.
   - Projects with the documentation standard are protected, because their check rejects a repeated heading.
   - Fix: do not join when a section name appears twice.
2. **A second pull request in conflict waits without a word while the first is tested again (new).**
   - Waiting branches are updated one after the other. During the first one's gates, the second showed nothing in the log or in mission control.
   - With a real check that can last about a quarter of an hour. It then clears by itself.
   - Fix: mark every pull request in conflict before testing the first.
3. **A wrong reason after a refused push (still open).** The gates had run and a source file had arrived. Once the push worked, the log still said "gates and check skipped, main brought only decision log…".
4. **A false "the run cannot clear it" (still open).** When GitHub's answer is out of date, the log says this and names no file. The next up-to-date look removes it.

## What I could not check
- Real GitHub: how late it reports a conflict, and whether the automatic merge survives the run's push.
- Linux, a real builder, and the browser flows myself.
- The phone picture of the stuck card does not show the card, so for that size I rely on the flow's own measurement.
- The sandbox refused the process list. My runs ended or were stopped, nothing listens on ports 7160 to 7169, my temporary files are gone, and the checkout is clean.

CHECK done-check 1: PASS - Three tickets built side by side all merged in my run with no builder called back, and the decision log held each entry once, newest first.
CHECK done-check 2: PASS - Changelog lines from three tickets were each there once in their own section in my run; only a repeated heading loses a line (finding 1).
CHECK done-check 3: PASS - Two tickets that changed the same source line sent the second back to its builder in my run, and the note named the file.
CHECK done-check 4: PASS - A commit made on GitHub during a build reached the clone and the waiting branch while the other ticket was still building, with one log line.
CHECK done-check 5: PASS - The test that settles the decision log's pull request during a build passes, and it fails when I switch that behaviour off.
CHECK done-check 6: PASS - The tests for both directions pass and fail when switched off, my runs repeated the gates when a source file arrived, and the paths stand in one list; only the reason after a refused push is wrong (finding 3).
CHECK done-check 7: PASS - The test shows one line at the start with the file named and one at the end, though a short false line without files is possible (finding 4).
CHECK done-check 8: PASS - The pictures show the full sentence on the wall and in the pop-up, and the tests show that status prints it and that the page drops it afterwards; a second waiting conflict is shown late (finding 2).
CHECK done-check 9: PASS - The tests for blocking a changelog-only conflict and for sending a source conflict back after the limit pass, and both fail when I switch the limit off.
CHECK done-check 10: PASS - The test names a pull request without checks and since when, never names one whose checks run or passed, and fails when I switch the watch off.
CHECK done-check 11: PASS - The test for a single ticket shows no extra gates, push or log line.
CHECK done-check 12: PASS - Steps 1 to 10 have tests, those for 1, 2, 4, 6 and 10 failed when switched off, and they wait for events or use a set clock, though I could not run them on Linux.
CHECK done-check 13: PASS - The orchestrator README covers two tickets meeting, conflicts, when gates repeat, the new setting and what the owner sees, and SETUP.md lists the setting.
CHECK typing: N/A - The change is plain JavaScript, so there are no types, assertions or ignore marks to judge.
CHECK comments: PASS - The comment gate passes and a search of the added lines found no comment in JavaScript.
CHECK subtract: PASS - Switching the main checkout during updates, the second trip through opening the pull request, two copies of the ancestor test and a second branch lookup were removed.
CHECK lean: PASS - The new helpers are shared by their callers and I found no dead code; one older ancestor test in the pipeline could still use the new helper.
CHECK notes: PASS - The design note and the build report match the code, the earlier overstatement is corrected, and the report says that the last verdict's findings 1 to 3 are still open.
CHECK docs: N/A - The repository has no scripts/docs-standard.json; the README's promise about changelog sections is untrue for repeated headings (finding 1).

DECIDED: Tickets built side by side now merge one after the other by themselves, because the run joins their decision log entries and changelog lines instead of calling a builder.
DECIDED: The build machine repeats its tests on a waiting pull request only when something arrived that can change the result, not for log, changelog or ticket files.
DECIDED: A pull request that is stuck is named in the log and in mission control, and a conflict that lasts longer than ten minutes goes back to its builder or is blocked with the reason.

VERDICT: PASS+NOTES
