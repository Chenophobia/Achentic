The goal of ACH-73 is that mission control counts only workers who are really at work, and that the total covers every kind of helper. The change does that, and I found nothing that blocks it.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0 with 903 tests and 0 failures.
- **Project check:** I read the orchestrator's run of `drive.mjs all`, because Chrome cannot start in my sandbox. It shows 76 flows passed and exit 0.
- **Pictures:** I looked at three from that run.
  - With four tickets paused, phone and computer both show 0 working and "4 tickets running".
  - With four at work, the computer shows 9 working and "4 tickets running".
- **Old code against new:** I ran the new `waiting.test.mjs` on a copy of master. Six of its seven tests fail there. The first fails with the trial's numbers: 5 working, made of 4 auto check and 1 logistics.
- **My own scenario on a live server, port 7161, read over HTTP:**

| Situation | Counted |
|---|---|
| Four wait for review, total 0 | 0; each shows "Verifier: next" |
| Total 2, two get a worker | 2 review, 1 logistics |
| One is sent back and its builder waits | 1 review, 1 logistics; "Builder: next" |
| Total 4, all have a worker | 1 dev, 3 review, 1 logistics |
| One runs its gates, then its check | 1 auto check, 3 review, 1 logistics |
| One waits for the documentation writer, three for review | 0 |
| All paused at the account limit | 0 |

- **Real Claude Code 2.1.212 with the real plugin, against my own stand-in service:**
  - **Total 1:** the forked skill was refused with "No worker is free for a helper… do this work yourself".
  - **Total 2:** it ran, with 2 workers counted during and 1 after. The transcript as it stood during the run lists it as a helper at work.
  - **Ordinary skill at a full total:** it ran and was not counted.
- **Odd skill files:** Windows line endings, a quoted value, a linked folder, a leading slash, unknown names and "context: fork" outside its proper place all gave the right answer.

## Notes, none blocking
1. **A damaged plugin list blocks every skill.** With a broken `installed_plugins.json`, an ordinary skill was refused too, with "The count of workers could not be read". A folder named `SKILL.md` makes the lookup fail the same way. The report admits both.
2. **Each skill lookup reads all installed plugins.** One lookup took about 0.1 s on this machine.
3. **The running line can change in one case.** From the code, a ticket paused at the account limit leaves "tickets running" at once, even while its checkout is still there. The orchestrator removes that checkout right after pausing, so this only closes a short gap. The report says so.

The design note and the report match the code and my runs. The change adds no escape hatches.

## What I could not check
- The real Claude service, or a forked skill started by a builder in a real run.
- The page in a live browser or on a real phone.
- The "tickets running" line in my own scenario, because my script did not read it. I rely on the pictures for it.
- The report's count of 26 skill names tried.
- The process list, which the sandbox blocks. Every program I started has ended, and nothing listens on ports 7160 to 7169. I removed my temporary files, and the repository is unchanged.

CHECK done-check 1: PASS - On a live server four waiting tickets counted 0 workers in every role, and the pictures still say "4 tickets running".
CHECK done-check 2: PASS - A ticket in its gates and then in its check counted under Auto check, and builders and reviewers holding a worker counted in their roles.
CHECK done-check 3: PASS - Waiting tickets returned their coming role as "next" and never as "working", and the pictures show it dimmed with the word "next".
CHECK done-check 4: PASS - In the real Claude Code program a forked skill was counted while it ran, freed afterwards, and refused in the usual plain words at a full total.
CHECK done-check 5: N/A - Claude Code does give a way to see such a skill, so the replacement sentence is not needed, and the README still names the built-in skills that are not counted.
CHECK done-check 6: PASS - The old sentence in `docs/05-unverified.md` is replaced by what the trial with real agents showed.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, suppression or other escape hatch.
CHECK comments: PASS - A search of the added lines in the `.mjs` files found no comment, and reading the page's diff showed none.
CHECK subtract: PASS - `waitingSteps` was replaced by `ticketSeats` with no caller left behind, and the hand-written crew sort became one rank table.
CHECK lean: PASS - The skill lookup has no equivalent in the repository, and I found no code left dead or unneeded.
CHECK notes: PASS - The design note and the build report match the code and my runs, including the limits they admit.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`, and the README changes I read match the code.

DECIDED: Mission control counts a worker only while it is really at work, and a ticket that waits shows which role comes next instead.
DECIDED: A project's run is not counted under Logistics while all its open tickets are paused or wait for a free worker.
DECIDED: A skill that starts an agent of its own counts toward the total and is refused when no worker is free, except skills built into Claude Code, which cannot be recognised.

VERDICT: PASS+NOTES
