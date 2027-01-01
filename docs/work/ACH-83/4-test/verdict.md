The change passes. The `orchestrator`, `sensors`, `template`, `mission-control` and `intake` code on `a140a1b` is the same as in the version judged at 15:19. Only one line of `CLAUDE.md` differs, and it came from master. I still ran the covering tests, the command-line comparison and the break-it tests again on this commit, and added six attacks of my own. There is no try-out skill, so I worked out how to run it from the README and the scripts.

**Blast radius**
- **The one safety fact:** nothing merges unless GitHub is green on the exact commit and the judge's pass covers that commit. I took each of the two out in a copy, and its own test failed (`j-mutations.txt`).
- **Old against new on the command line:** the old version ran the full gates on the machine and asked GitHub for auto-merge. The new one ran only `quick`, opened a draft, and merged with the exact commit named (`j-attacks.txt`).
- **Cleared:** projects that stay on `machine` still run the full gates, and guide pages that the gates reject no longer reach main.

**Notes, none of which fails the ticket**
- **Two rounds here for now:** where `docs/ADR.md` is still on the branch, as in this repository, the records start a second round. Run `move-records` before the first ticket after the release.
- **Odd logs stop the run:** a failed-test log with a zero byte, or with one 5 MB line, ends the run with an error. The old version does the same with red gate output.
- **Empty setting:** `ACHENTIC_QUICK` set to nothing still counts as a quick line, so the quick checks would be skipped.
- **Weak test:** the test named "stops the judge" still passes when the stop is taken out. The stop itself works: a judge with up to 30 seconds left was ended, and the whole ticket took 3.2 seconds.
- **For the docs writer:**
  - `orchestrator/rules.md:24` still says "The gates exit 0" under Done.
  - `docs/05-unverified.md` lacks a blank line before the ACH-84 heading.

**Not checked**
- Anything at the real GitHub, including a real ticket's rounds, times and pull request.
- The `ps` lookup, which the sandbox refuses.
- The speed of a full round, which the ticket leaves to the release.

All proof files are in `.verify-evidence/judge` unless another place is named.

LINE 1: PASS - On the command line the new version ran only "quick" on the machine where the old one ran "full" (j-attacks.txt, C1); the fake-Claude test with records outside the branch counts exactly one round (final-tests.txt). Projects that have not moved their records get a second round at GitHub, see the notes.
LINE 2: PASS - Red quick checks pushed nothing and opened no pull request (attack-2.txt, A1, same code); a red quick line after a join was not pushed either (j-own.txt, J6); green ones went up as a draft. The security ticket is not merged, so there was nothing to join.
LINE 3: PASS - `besideRound` in pipeline.mjs starts the judge right after the draft opens, and the prompt the judge got says "Do not run the project's tests or its gates" and to use the time on the running app (j-attacks.txt, C1).
LINE 4: PASS - A red test ended a judge with up to 30 s left, the whole ticket took 3.2 s, and it went to the builder as attempt 2 with one no counted (j-own.txt, J1); the test checks that the failed test's name and output reach the same builder (final-tests.txt).
LINE 5: PASS - The tests for cancelled, out of time with the slowest tests, never started and unreachable GitHub all pass (final-tests.txt); mixed and unknown results never merged (attack-1.txt, A6, same code).
LINE 6: PASS - Taking out the judge's proof or the green proof each makes its own test fail (j-mutations.txt); the merge names the exact commit and the draft became ready only after the pass (j-attacks.txt, C1).
LINE 7: PASS - The tests for joining main, testing the result before the merge, judging again and sending a clash to the builder pass (final-tests.txt); a join that breaks the quick checks went back to the builder unmerged (j-own.txt, J6).
LINE 8: PASS - With records outside the branch, which ACH-81 brought for this purpose, the tested commit is the one that merges (final-tests.txt). Where `docs/ADR.md` is still on the branch the records start a second round, as the report says.
LINE 9: PASS - A project that says `github` without pull requests ran one full round on the machine (j-own.txt, J5); broken `achentic.json` files mean `machine` (attack-1.txt, A4) and a change works at the next ticket (attack-2b.txt, A7), both on the same code.
LINE 10: PASS - I counted 980 test lines on master and 1,037 here, with none removed; the report lists the counts and the measured times. Speed is left to the release, as the line says.
LINE 11: PASS - The log reads "round at GitHub on 402f18c, started by the builder's change, passed after 1 s", with the same kind of line for records, failed and replaced rounds (j-attacks.txt, j-own.txt).
LINE 12: PASS - `roles/builder.md` says it for the builder and the coder, also about running a timed-out test alone first; the tests for the first try, a rejection and a stop pass, and fail when the section is taken out (j-mutations.txt).
LINE 13: PASS - The "gates output, green" line is gone from both ticket templates, the ticket form and the two sensors, and `template/AGENTS.md` says to run only what you changed (read in the diff).
POINT 1: PASS - All 13 lines hold, with the proof saved in .verify-evidence/judge; the limit on lines 1 and 8 is named above.
POINT 2: PASS - Quick checks exit 0, 73 of 73 covering tests passed on this commit, and 41 browser flows passed (.verify-evidence/orchestrator-check.txt).
POINT 3: PASS - Two runs at once merged once (j-attacks.txt, C2), a 300,000-line log stayed short for the builder (J2), and the owner's merge on a red round merged nothing (J4); the zero-byte crash (J3) is the same in the old version (j-old-nul.txt).
POINT 4: PASS - The judge's gate run, the advice to run the whole check and the second copy of the failure reader are gone, and the ACH-89 ticket file does not come back.
POINT 5: PASS - The no-comments gate passes, and no gate, workflow, `.claude` or `CLAUDE.md` file is changed against master.
POINT 6: PASS - The report's claims match what I saw, including the test counts, the second round in this repository and what never ran at the real GitHub.
ATTACKS: A failing log with 300,000 lines was cut short, one with a zero byte stopped the run as in the old version, the owner's merge on a red round merged nothing, and two runs at once merged once; earlier on the same code, shell code in a title was not run and a stranger's forced push blocked the ticket. Sign-in and other people's data do not apply, because no screen or server changed.
DECIDED: All tests of a ticket now run at GitHub while the judge tries the app, and nothing merges unless both say yes to exactly the same code.
DECIDED: Achentic itself moves to this at the first ticket after the release, and its records should be moved to the notes folder first, or each ticket is tested twice.
DECIDED: Nothing has run at the real GitHub yet, so watch the first real ticket closely.
VERDICT: PASS
