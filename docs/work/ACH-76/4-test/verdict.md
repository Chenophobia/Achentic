# ACH-76: Achentic sets the number of agents by itself

The goal was that the machine stays busy but not overloaded, and the owner only divides the places. The change does that. All 12 done-checks held. I found one narrow bug that the page and the command cannot trigger, and a few small mismatches in the text.

## What I ran
- **Gates:** `sh scripts/gates.sh` exits 0, with 951 of 951 tests passing.
- **Project check:** I read the orchestrator's run of `drive.mjs all`. All 41 flows passed, exit 0, and it ran after the last commit.
- **Live mission control server, made-up machine readings:**

| Situation | Total |
|---|---|
| Fine, no work waiting | stayed at 8 |
| Fine, work waiting | 8 → 9 |
| Memory tight | 9 → 7 |
| Processor steady at 82% | stayed at 7 |
| Processor at 97% | 7 → 6 |
| Fine again within 10 minutes | stayed at 6 |
| Memory critical for long | fell to 1, never lower |

- **Real orchestrator runs with the repository's stand-in agent:**
  - Three projects: the total rose from 3 to 6, and projects borrowed free places and gave them back. All 12 tickets merged.
  - Two projects: the total fell from 6 to 1 while 6 agents worked. None was stopped, new starts waited, and all 8 tickets merged on the first try.
  - With the free-space limit set above what the disk had, nothing started.
- **Presses:** I tried 3,225 random presses on the numbers. The parts never added up to more than the total, and no other project was paused by accident.

## What I found
1. **A malformed request erases the total.** `POST /api/limits` with `{"name":"total","from":"first"}` answers 200 and deletes the total.
   - After that, the command accepted 50 agents for one project, and tight memory no longer lowered anything. `limits total 8` repaired it.
   - The cause is `orchestrator/lib/workers.mjs:67`, which skips the number check whenever `from` is given. The fix is to refuse `from` together with `total`.
   - The page and the command never send this, so I count it as a note.
2. **Numbers do not always come back.** `orchestrator/README.md` says the numbers you set return when the total rises. After a press under a lowered total they do not: 5, 2, 1 became 1, 1, 1 and stayed there at a total of 8. The build report admits this, but the README does not.
3. **With fewer places than projects, a press can land elsewhere.** Minus on one project, or giving it a second place, can hand the place to a waiting project. The report names only the giving case.
4. **Small text points:**
   - `docs/05-unverified.md` lists `gates.sh` as run, while the report says its author did not run it in the last round.
   - The README still says "under Workers", but the page is now Settings.
   - `page.js:135` lost a space.

## What I could not check
- The page in a browser myself. I relied on the saved browser check and the pictures.
- Real memory readings. The server found `/usr/sbin/sysctl` with the short search path, but the sandbox refused to let it run.
- Real Claude agents, and whether Claude sends a plan percentage to background runs or on which scale. Until it does, the answer is "not known".
- The process list, which the sandbox blocks. My scripts stopped every server and run they started, and ports 7300 to 7309 are closed. My temporary files are gone and the repository is unchanged.

The shell refused several of my first scripts because of how they were written, so I ran the same checks as single Node commands.

CHECK done-check 1: PASS - On the live server the total rose from 8 to 9 with work waiting and fell with tight memory and with a 97% busy processor, and the made-up-readings test passes.
CHECK done-check 2: PASS - The total fell from 6 to 1 with 6 agents working and none was stopped, and nothing started with free disk under the limit.
CHECK done-check 3: PASS - Shares are counted in agents and never added up to more than the total in 3,225 random presses.
CHECK done-check 4: PASS - The browser flow shows "8 of 8 given out" and the question who gives one up, and I saw the command and the second of two simultaneous presses refused.
CHECK done-check 5: PASS - Saved numbers 2, 2 and 6 with a total of 8 became 2, 1 and 5 at the first start, and the notice was gone once read.
CHECK done-check 6: PASS - As the live total fell to 7 and 6 every project kept at least one, and the larger shares gave up places.
CHECK done-check 7: PASS - In the three-project run projects worked above their share, the places went back as tickets ended, and all 12 tickets merged.
CHECK done-check 8: PASS - The live server returned the total, the parts, the machine's state and both plan windows.
CHECK done-check 9: PASS - The live server said "not known" without a percentage, and the test with made-up records shows the last known time once a figure is old.
CHECK done-check 10: PASS - The total stayed put over about 10 steady readings at 82% busy and did not climb back within 10 minutes of a fall.
CHECK done-check 11: PASS - The short-search-path test passes and the live server reached the command by its full path, though the sandbox refused the reading itself.
CHECK done-check 12: PASS - The test with two sensors on and nothing being built gives 0, and the live server also said 0 when idle.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion or other escape hatch.
CHECK comments: PASS - A search of the added lines found no code comment.
CHECK subtract: PASS - The presses on the total, the separate project maximum of 20, the ticket count on the board and the `began` marker were removed.
CHECK lean: PASS - The change extends the existing ledger and machine sampler, and I found no near-duplicate or dead code.
CHECK notes: PASS - The design note and report match the code and name the main trade-offs, apart from the small gaps listed above.
CHECK docs: N/A - The repository has no scripts/docs-standard.json; the README mismatches are listed as notes.

DECIDED: Achentic now sets the total number of agents from the machine's memory, processor and disk, and you only divide that total over your projects.
DECIDED: When the total drops, running agents finish and only new starts wait, and a borrowed place goes back when its ticket is done.
DECIDED: How much of your Claude plan is used reads "not known" until Claude itself sends a percentage.

VERDICT: PASS+NOTES
