I worked out how to start and use the project from README.md and its scripts, because it has no try-out skill. Proof files are in `.verify-evidence/judge/`, and this round's start with `r5-`.

**The findings of the last verdict (judged commit 4895841) are fixed:**
- A ticket that brings one feature and removes another now stands at the new one.
- One ticket shared by two listed features shows at both.
- `--draft --accept` together prints the usage. This one rests on the builder's passing test.

**Blast radius**
- **The one fact it is safe because of:** the log entry's extra free text is read back unchanged, and only the new feature code reads it. A search found no other reader. The log, notes, release, guides and sensor tests pass.
- **Old against new:** I served both versions side by side. The home page, workforce, limits and the untouched project's ticket list had the same status and size. The demo project's ticket list differed in size because I had added nine tickets to the new copy only.
- **Cleared:** `namedIn` only moved to another file. Its one change is that it now ignores `<...>` template text. A project whose records have moved to the notes folder gives the right list.

**Notes (none fails the ticket)**
- Two `--draft` runs at once: one wins and nothing is lost, but the loser prints a raw `EEXIST` message.
- A waiting removal that misspells a feature's name shows that misspelled name as "live" until it merges.
- A second `Change: new` ticket on a live feature shows it as "being built". The report says so.
- A removed feature leaves the list at the merge, before the release. The report says so.
- No real Claude run has written a list yet. The report says so too.

LINE 1: PASS - `GET /api/apps/<name>/features` on the running server gave one row per feature with its tickets, showing planned, being built, on the test copy and "live since 1.2.0"; the old version answers 404 (r5-drive.txt)
LINE 2: PASS - on the running server one feature went planned, being built, on the test copy, live since 1.1.0, and back after "go back" (r5-life.txt); the test "a feature goes from planned to being built, to the test copy, to live since its version, and back" passes (r5-tests.txt)
LINE 3: PASS - LJA-20 "Export" and the fix LJA-21 "export" gave one row (r5-drive.txt); a fix on the live feature Login kept it live and made no new row (r5-new.txt)
LINE 4: PASS - after the removing ticket merged, the feature left the list, also in a project with moved records (r5-new.txt, r5-moved.txt); the log entry holds the date, the sentence and "Removes feature:", checked by the test "a removed feature leaves the list, and the decision log says when and why" (r5-tests.txt)
LINE 5: PASS - with a stand-in for Claude, `features --draft` passed on the instruction to read code and guide pages plus all old tickets, and wrote a draft the list did not use; I corrected "Login" to "Sign in", and after `--accept` the corrected name stood in the list (r5-drive.txt)
LINE 6: PASS - `features.md` lies in the project's machine folder and the repository stayed clean ("repo status: []", r5-drive.txt); `features` prints the list, and both ticket templates tell the writer to take the name from it
LINE 7: PASS - tickets with no, blank, too long or `<...>` feature names all stood under "no feature named" (r5-drive.txt, r5-moved.txt)
POINT 1: PASS - all seven lines were tried on the running server or the real command, with output saved in r5-drive.txt, r5-life.txt, r5-new.txt and r5-moved.txt
POINT 2: PASS - quick gates exit 0 (r5-gates.txt), 222 of 222 covering tests pass (r5-tests.txt), the orchestrator's check passed 41 of 41 flows after the last commit (orchestrator-check.txt), and the old and new servers answered alike on untouched routes (r5-drive.txt)
POINT 3: PASS - contradicting lines, a 50,000-line list, two drafts at once, a missing project folder and Windows line ends caused no crash or lost data (r5-new.txt, r5-race.txt, r5-moved.txt); a corrected draft and an accepted list are never overwritten (r5-drive.txt, r5-tests.txt)
POINT 4: PASS - the ticket names nothing to remove; `namedIn` was moved, not copied, and its old place in sensors/lib/notes.mjs is gone
POINT 5: PASS - the changed code has no comments, adds no package, starts Claude only through the existing `ask`, leaves the pages alone and comes with tests
POINT 6: PASS - the report's rules, limits and "Not verified" list match what I saw, including that no real Claude wrote the draft
ATTACKS: On the throwaway copy, a foreign Host header and a POST from outside the page got 403, and a path with ../ and an unknown project got a plain 404 with no inner details. Script text in names came back only as JSON data, a 200-character name and a key-like name were not taken as feature names, and `__proto__` was harmless.
DECIDED: Every project now has a list of its features that shows where each one stands, worked out from the tickets, merges and releases.
DECIDED: Claude can write a project's first list as a draft, and nothing uses it until you have corrected and accepted it.
DECIDED: A removed feature leaves the list as soon as the removing ticket is merged, and the decision log keeps when and why.
VERDICT: PASS
