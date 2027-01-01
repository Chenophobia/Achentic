This may merge: line 9, which failed last time, now holds on every route I tried. I worked out how to start it from `README.md` and the scripts, because there is no try-out skill. I ran the real orchestrator on throwaway projects with a stand-in for Claude, on both the old and the new version.

LINE 1: PASS - In `.verify-evidence/judge/new.txt` every question reached an architect on opus at xhigh, with only Read, Grep, Glob and web tools. All 47 lines of its role file are in the ticket's text. An architect run that wrote a file was thrown out and the ticket stopped (scene `voids`). I ran questions from tickets, notes and a builder; the judge's own question I only read in code and test.
LINE 2: PASS - `.verify-evidence/judge/ticket-section.txt` shows the choice, what to follow, what can go, the undo and the check in the ticket word for word, including odd characters.
LINE 3: PASS - Scene `midbuild` in `.verify-evidence/judge/new.txt`: the builder stopped with a question and its half-done file was committed. The architect decided, and the same session `b-1` went on, still at attempt 1. T-2 finished meanwhile. The start-to-end test exists in `orchestrator/test/architect.test.mjs:112`; I read it and did not run it.
LINE 4: PASS - Scene `contest` in `.verify-evidence/judge/new.txt`: ARENA started the two picked researchers, then their critiques, and the same architect session ruled. In `badPick` (`.verify-evidence/judge/more.txt`) an unknown name was left out. Scoring and working in the best parts are instructions in `orchestrator/roles/architect.md`, not seen with a real Claude.
LINE 5: PASS - Scene `contest` in `.verify-evidence/judge/new.txt`: a sharper question was asked once, and the next prompt said the arena is not opened again. Taking agreeing designs without points is an instruction in `orchestrator/roles/architect.md`, which I only read.
LINE 6: PASS - Scene `arenaLine`: the new version turns the line into a question to the architect (`.verify-evidence/judge/new.txt`), while the old one opened the contest directly (`.verify-evidence/judge/old.txt`). A search of the code found no router or arena judge left.
LINE 7: PASS - `orchestrator/roles/researcher-structure.md` is named Structure, the old file is gone, and `badPick` in `.verify-evidence/judge/more.txt` shows it at work as Structure.
LINE 8: PASS - Scene `lateBase` in `.verify-evidence/judge/new.txt`: after the merge and the tidy step, `docs/adr/T-1.md` and the line in `docs/ADR.md` are on main while the ticket file is gone.
LINE 9: PASS - The architect was asked before the next build on every route: in the ticket, in contradicting lines, under a forged heading, in a command-line note, in a note after a pass, and on the base branch while the judge read (`.verify-evidence/judge/new.txt`, `.verify-evidence/judge/more.txt`). Notes sent from mission control and its start over did the same (`.verify-evidence/judge/web.txt`).
LINE 10: PASS - Scene `stranger` in `.verify-evidence/judge/new.txt`: an option without the sentence was asked for again. Scene `neverSafe` in `.verify-evidence/judge/more.txt`: missing twice stops the ticket, and a retry asks the architect again before any build.

POINT 1: PASS - All ten lines hold; the runs are in `.verify-evidence/judge/new.txt`, `.verify-evidence/judge/more.txt` and `.verify-evidence/judge/web.txt`, and the parts I only read are named above.
POINT 2: PASS - A plain ticket takes the same steps, models, levels and files on old and new (scene `plain` in `.verify-evidence/judge/old.txt` and `.verify-evidence/judge/new.txt`). An ordinary note still goes straight to the builder (`ordinary` in `.verify-evidence/judge/web.txt`).
POINT 3: PASS - Huge, hostile, contradicting and repeated input caused no wrong build or lost decision (`.verify-evidence/judge/more.txt`). A fourth question stops the ticket instead of looping.
POINT 4: PASS - The router, the arena judge and `orchestrator/test/arena.test.mjs` are gone as the ticket asks. Most of the old test subjects have a successor in `orchestrator/test/architect.test.mjs`; only the dropped behaviour has none. Nothing still refers to the removed names.
POINT 5: PASS - No comments, no new package, no changed gate file in the change, and the changed behaviour has tests, by the rules in `CLAUDE.md`; proof is the diff from 8c2332d to 6f3c680.
POINT 6: PASS - `docs/work/ACH-90/3-build/report.md` matches what I saw and names its own gaps. Its "304 tests pass" is a claim I did not check, because the tests run at GitHub.

ATTACKS: I tried a 60,000-character question with a script tag and replacement characters (kept as plain text), `Security: no` beside `Security: yes` (the yes won), a forged decision heading (renamed, architect still asked), and an architect that writes a file (result void). I also tried an unusable answer twice (stopped), a fourth question (stopped), bad researcher names (left out) and two runs started at once (one worked, the other ended with a file error, and the ticket was built once).

DECIDED: Anything about logins, keys, private data or money now goes to the architect first, even when you add that line later in a note.
DECIDED: If the architect twice gives no usable answer, or agents ask for a fourth choice on one ticket, the ticket stops and waits for you.

**Notes, none of which stops the merge**
- **Real use is unmeasured:** no real Claude has answered an architect question yet, so time and cost are unknown. The report says so too.
- **Judge's level:** it is still chosen from the ticket as first filed, the same as before this change. A security line added later reaches the architect but does not raise the judge's level.
- **Questions starting with `<`:** an `Architect:` line that begins with `<` is taken for an unfilled template slot and skipped without a word.
- **Two runs at the same instant:** one can end with a missing-file error. The code that writes that file is not changed here. One try on the old version did not show the error.
- **One option only:** an answer with a single option is accepted. The report says so.
- **Late lines:** a line added to the base branch after a ticket is ready to merge is not asked. The report says so.
- **Not tried:** I did not open mission control's pages, because starting its server needed an approval nobody was there to give. I read its changes and ran its send-back requests through the real code.
- **Clean-up:** every run I started had ended and ports 7300 to 7309 are free. The sandbox did not let me list processes.

VERDICT: PASS
