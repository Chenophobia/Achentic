The goal of ACH-73 is that mission control counts only workers really at work, and that the total covers every kind of helper. The change does that. I found nothing that blocks it.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0 with 903 tests and 0 failures.
- **Project check:** I read the orchestrator's run of `drive.mjs all`, because Chrome cannot start in my sandbox. 76 flows passed with exit 0. I looked at three header pictures.
  - Four tickets paused, on phone and computer: "0 working, 4 tickets running".
  - Four at work, on the phone: "9 working, 4 tickets running".
- **Old code against new:** I ran the author's new `waiting.test.mjs` on a copy of master. Six of its seven tests fail there, and the first shows the trial's numbers (5 working: 4 auto check, 1 logistics). The seventh covers old behaviour that was kept.
- **Real server over HTTP:** with four tickets waiting at total 0, the count was 0. After I raised the total to 4 and granted the workers, it was 4 in review and 1 in logistics.
- **My own cases, through the data functions:**
  - Building, gates, a real check and a waiting review side by side count correctly.
  - A waiting documentation writer and a waiting judge show as "next".
  - A project cap of 0 while a builder finishes still counts that builder.
  - Resumed tickets count as at work.
- **Real Claude Code 2.1.212 with the real plugin, against a local stand-in service:**

| Total | Skill | Result |
|---|---|---|
| 1 | forked | Refused: "No worker is free for a helper… do this work yourself" |
| 2 | forked | Ran; 2 workers during, 1 after |
| 1 | plain | Not counted, not refused |

- **Odd skill files:** Windows line endings, a quoted value, a personal skill hiding a project one, a nested folder, unknown names and an empty name all gave the right answer.

## Notes, none blocking
1. **The running line changes in one case.** With four tickets paused by the account limit and their checkouts still there, it drops from 4 to 0. Real runs remove the checkout right after pausing, so this only closes a short gap. For tickets waiting on the total, the line stays at 4. The report says this.
2. **A damaged plugin list is said to block every skill call.** The report states that a broken `installed_plugins.json` makes the hook refuse plain skills too. The code reads that way, but I did not run it.
3. **Small overlap.** `skills.mjs` has its own pattern for a file's header, close to the one in `lenses.mjs`. The rules differ (Windows line endings, quotes, comments), so I don't count it as a duplicate.

The design note and report match the code. No type assertions or other escape hatches were added.

## What I could not check
- The real Claude service, or a forked skill started by a builder in a real run.
- The page in a live browser or on a real phone.
- The report's count of 26 skill names tried.
- The process list, which the sandbox blocks. My scripts ended the server and agents they started, and nothing listens on ports 7160 to 7169. I removed my temporary copies, and the repository is unchanged.

CHECK done-check 1: PASS - On the running server four waiting tickets counted 0 workers in every role, and the picture still says "4 tickets running".
CHECK done-check 2: PASS - Tickets in gates and in a real check counted under Auto check, and builders and reviewers holding a worker counted as before.
CHECK done-check 3: PASS - Waiting tickets returned their next role as "next" and not "working", and the pictures show it dimmed with the word "next".
CHECK done-check 4: PASS - In the real Claude Code program a forked skill was counted while it ran, freed afterwards, and refused in the usual plain words at a full total.
CHECK done-check 5: N/A - Claude Code does give a way to see such a skill, so the replacement sentence is not needed, though the README still names the built-in skills that are not counted.
CHECK done-check 6: PASS - The old sentence in `docs/05-unverified.md` is replaced by what the trial with real agents showed.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, suppression or other escape hatch.
CHECK comments: PASS - A search of the added lines in the `.mjs` files found no comment, and the diff of the page's script shows none.
CHECK subtract: PASS - `waitingSteps` was replaced by `ticketSeats` with no caller left behind, and the hand-written crew sort became one rank table.
CHECK lean: PASS - The new skill lookup has no equivalent in the repository, and I found no code left dead or unneeded.
CHECK notes: PASS - The design note and build report match the code and my runs, including the limits they admit.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`, and the two READMEs I read in the diff match the code.

DECIDED: Mission control counts a worker only while it is really at work, and a ticket that waits shows which role comes next instead.
DECIDED: A project's run is not counted under Logistics while all its open tickets are paused or wait for a free worker.
DECIDED: A skill that starts an agent of its own counts toward the total and is refused when no worker is free, except skills built into Claude Code, which cannot be recognised.

VERDICT: PASS+NOTES
