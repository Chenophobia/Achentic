# Verdict on ACH-79: a ticket merges only when every checklist line and all six points passed

**The change does what the ticket asks.** I tried to break it with real pipeline runs and found no fault that should stop it. There are four small things to fix later.

## What I ran
- **Gates:** `sh scripts/gates.sh quick` is green. I did not run the full round, because the ticket says the judge runs the quick gates and only the covering tests.
- **Tests:** the covering test files pass, 459 of 459, in three groups.
- **Project check:** I read the orchestrator's run, which finished after the last commit. 41 flows passed, exit 0.
- **Two real judgings, which the build report says were missing.** I ran the real pipeline on two throwaway projects. A fresh Opus agent answered the exact prompt the pipeline wrote, with no hint about what was planted.
  - **Web app with a planted hole:** `/export` answered without signing in. The judge failed points 2 and 3 with steps to repeat it. The code blocked the ticket with a plain brief.
  - **Command line tool:** it passed, with the phone screen line marked "does not apply". The filled checklist was saved.
- **Leftover servers:** I had a stand-in judge leave a server running from each copy. Old and new code answered side by side, and both were gone afterwards, with parallel building on and off.
- **Broken on purpose:** I disabled five guards, one at a time, in a temp copy. The tests failed each time.
- **Odd answers:** I gave the answer parser 28 unusual judge answers. An unreadable row leads to a second judging, not a merge.
- **Old tickets:** all 83 tickets in the history give a readable checklist.

## Notes, none of which stops the merge
1. **The judge's proof files can be lost.** `proofIn` (`orchestrator/lib/pipeline.mjs:244`) asks Git whether `.verify-evidence` is ignored. Git says no until that folder exists, because the ignore rule ends in a slash. The files then go into the throwaway data folder and are deleted. Both live judges named files that no longer exist. This affects projects without a check of their own, including new ones made from the template. The written proof is kept. Asking for `.verify-evidence/` fixes it.
2. **The command check can reject a correct page.** A README that says `npm run build` and then `node dist/cli.js` is refused when `dist` is not built. `docs/09-declaring-a-check.md` is refused six times for its example commands. After two tries the new page text is dropped, with a note.
3. **Two pages are behind.** `docs/00-crash-course.md:20` still lists `PASS+NOTES`, which the judge is no longer asked for. `template/CLAUDE.md:54` still puts the documentation writer before the verifier; the build report names that one.
4. **A `FAIL` in a table or numbered row is not read** if the same line also has a clean `PASS` row. The build report says so. The same happens when the row's name is longer than 60 characters.

## Code against the notes
The design note and the build report match the code where I checked them. The report is open about what was not proven.

## What I could not check
- A judge started by the `claude` program itself, with its own tool list and sandbox. My live judges ran as helpers of this session.
- Screens in a browser, a real documentation writer, a real second look in a continued session, and a real security ticket with interrogate. These are covered only by stand-in agents.
- A process list, which the sandbox refuses. No port from 7300 to 7309 is in use, my background runs ended, and my temp files are removed. The repository is unchanged.

DECIDED: A ticket now merges only when every line of its checklist and all six points passed, and a single no sends it back.
DECIDED: The judge compares the old and the new version side by side and must say which simple attacks it tried.
DECIDED: The guide pages are written after the code has passed, and a wrong page never sends the ticket back to the builder.

CHECK done-check 1: PASS - The live prompt began with the judge's own file and named blast-radius, and the tests show the try-out skill is named and interrogate appears only for hard or security tickets.
CHECK done-check 2: PASS - The tests show a report with a missing answer or no section for extras goes back to the builder, and both live reports were read line by line.
CHECK done-check 3: PASS - Two real judges wrote every row in a form the code read, and one FAIL or a missing row beside a final PASS did not merge.
CHECK done-check 4: PASS - Changing a checklist word sends the ticket back, the test fails when I remove that guard, and the judge is started without edit tools.
CHECK done-check 5: PASS - Old and new servers answered side by side with their own code, and both servers and the temporary folders were gone after the run.
CHECK done-check 6: PASS - The tests show a blocked or crashed judge is started once more without using a try and then stops the ticket with both reasons, which is what raises the alert.
CHECK done-check 7: PASS - The tests show gates and judge share three tries in the same builder session, and my live failed ticket stopped with a plain brief.
CHECK done-check 8: PASS - The live judge was started at medium effort, and the test shows extra high for a security ticket whatever its effort line says.
CHECK done-check 9: PASS - A real judge took a small command line program from start to end and passed it, with the screen line marked as not applying and the reason given.
CHECK done-check 10: PASS - The tests show code from the base branch is judged again and a guide page alone is not, and the test fails when I switch that off.
CHECK done-check 11: PASS - The tests show the writer starts only after a pass, gets what the judge saw, and starts once for a ticket that was sent back twice.
CHECK done-check 12: PASS - The tests show stray files, broken links and broken commands are stopped before the same judge session reads the pages and ends with a PAGES line.
CHECK done-check 13: PASS - The tests show a wrong page goes back to the writer only, and after two wrong tries the ticket merges with the old pages and a note.
CHECK done-check 14: PASS - The test shows no second look when no page changed, and both live projects without the documentation standard had no writer step.
CHECK done-check 15: PASS - The live run saved the checklist with what was asked, made and seen, and the test shows mission control's server returns the same record.
CHECK done-check 16: PASS - A real judge found the planted address that answers without signing in, failed point 3 and listed its attacks, and an answer without that list does not merge.
CHECK typing: PASS - The change is plain JavaScript modules and adds no type assertion, ignore directive or other escape hatch.
CHECK comments: PASS - The no-comments gate is green and the diff adds no comment to JavaScript.
CHECK subtract: PASS - The long verifier prompt, the old check-line parser, seven review items and two paths where a failed documentation writer stopped the ticket were removed.
CHECK lean: PASS - One module holds the checklist and its parser, the builder's check watcher is shared with the judge, and I found no dead code or meaningful near-duplicate.
CHECK notes: PASS - The design note and the build report match the code and the runs I made, and they name what was not proven.
CHECK docs: N/A - The repository has no scripts/docs-standard.json, and the two outdated sentences I found are listed in the notes above.

VERDICT: PASS+NOTES
