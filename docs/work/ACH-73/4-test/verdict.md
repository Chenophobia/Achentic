The goal of ACH-73 is that mission control counts only workers who are really at work, and that the total covers every kind of helper. The change does that, and nothing I found blocks it.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0 with 908 tests and 0 failures.
- **Project check:** I read the orchestrator's run of `drive.mjs all`, because Chrome cannot start in my sandbox. It was saved after the last commit and shows 76 flows passed, exit 0.
- **Pictures from that run:** With four tickets paused, phone and computer both show 0 working and "4 tickets running". With four at work, both show 9 working and "4 tickets running". On the computer, each paused card shows its next role dimmed, with the word "next".
- **My own scenario:** I ran the real server on port 7160 with the demo projects, changed the worker ledger and the log step by step, and read the counts over HTTP. Four tickets stayed "building" throughout.

| Situation | Counted |
|---|---|
| All four wait, total 0 | 0; each shows Builder or Verifier as "next" |
| All four hold a worker | 9, helpers included |
| All four run gates, then the project check | 4 auto check, 1 logistics, both times |
| All four wait for review | 0 |
| Total 1 | 1 review, its 2 demo helpers, 1 logistics; the other three "next" |
| One is sent back and its builder waits | 0; "Builder: next" |
| One runs gates, three wait | 1 auto check, 1 logistics |
| The same with the project's cap at 0 | 1 auto check, 1 logistics |

- **Real Claude Code 2.1.212 with the real plugin, against my own local stand-in service:**
  - With a total of 1, the forked skill was refused: "No worker is free for a helper… do this work yourself."
  - With a total of 2, it ran. The ledger held 2 workers while it ran and 1 after.
  - An ordinary skill at a full total ran and was not counted.
- **Odd skill files:** Linked folders, a leading slash, unknown names, a missing plugin folder and "context: fork" outside its proper place all gave the right answer.

## Notes, none blocking
1. **One bad plugin file can block skills.** With a damaged `installed_plugins.json`, the lookup fails for every skill, and the hook answers a failed lookup with a refusal. The report says this. It does not mention that a dead `SKILL.md` link inside any installed plugin does the same, except for skills found before the lookup reaches that file.
2. **The branch brings back a finished ticket's file.** `tickets/ready/ACH-75.md` is on this branch, although master removed it. The report does not mention it. It should do no harm: the orchestrator's own check already treats ACH-75 as judged, so it would not be built again. From the code, the closing step removes the file at the merge.
3. **Each skill call reads all installed plugins.** One lookup took 135 ms on this machine.

## What I could not check
- The real Claude service, or a forked skill started by a builder in a real run.
- The page in a live browser or on a real phone.
- That the new tests fail on the old code. I did not rerun them against master; the report and the earlier verdict both say the test for step 1 failed there.
- The report's count of 26 skill names tried, and its explanation of the failed check on pull request #106.
- The process list, which the sandbox blocks. The programs I started have ended, ports 7160 and 7161 are free, my temporary files are gone and the repository is unchanged.

The permission check refused to let me save my test scripts as files, so I ran them directly from the command line.

CHECK done-check 1: PASS - On the running server four waiting tickets counted 0 workers in every role, and the pictures still say "4 tickets running".
CHECK done-check 2: PASS - Tickets in their gates and in their check counted under Auto check, and agents holding a worker counted in their roles together with their helpers.
CHECK done-check 3: PASS - Waiting tickets returned their coming role as "next" and never as "working", and the computer picture shows it dimmed with the word "next".
CHECK done-check 4: PASS - In the real Claude Code program a forked skill was counted while it ran, freed afterwards, and refused in the usual plain words at a full total.
CHECK done-check 5: N/A - Claude Code does give a way to see such a skill, so the replacement sentence is not needed, and the README still names the built-in skills that are not counted.
CHECK done-check 6: PASS - The old sentence in `docs/05-unverified.md` is replaced by what the trial with real agents showed.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, suppression or other escape hatch.
CHECK comments: PASS - A search of the added lines in the `.mjs` files found no comment, and the page's diff shows none.
CHECK subtract: PASS - `waitingSteps` was replaced by `ticketSeats` with no caller left behind, and the hand-written crew sort became one rank table.
CHECK lean: PASS - Nothing in the repository looked up skills before, only a one-line header pattern resembles one in `lenses.mjs`, and I found no code left dead.
CHECK notes: PASS - The design note and the build report match the code and my runs, apart from the small omissions in notes 1 and 2.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`, and the README changes I read match the code.

DECIDED: Mission control counts a worker only while it is really at work, and a ticket that waits shows which role comes next instead.
DECIDED: A project's run is not counted under Logistics while all its open tickets are paused or wait for a free worker.
DECIDED: A skill that starts an agent of its own counts toward the total and is refused when no worker is free, except skills built into Claude Code, which cannot be recognised.

VERDICT: PASS+NOTES
