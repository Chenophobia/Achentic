I ran the real watcher (`orchestrator/alerts.mjs --once`), the launcher and mission control against made-up projects. Small local servers stood in for Discord and Uptime Kuma, and a fake `gh` stood in for GitHub. This project has no try-out skill, so I worked out how to start things from `README.md`, `orchestrator/README.md` and the scripts. Scripts and output are in `.verify-evidence/judge/`.

Since the last judged commit (`1621ff5`), the only code change is one cleanup line in `mission-control/test/review.test.mjs`. I still tried every line again myself.

**Blast radius**
- **The fact it is safe because of:** the record of what was posted keeps its keys and shape, so choosing a channel per project cannot repost anything. I proved it in the running program: the old version posted 15 cards and wrote the record, and the new version read it and posted 0, also after addresses were added.
- **Checked and cleared:**
  - Projects `my`, `my-app` and `my.app2` side by side do not catch each other's alert files.
  - Merges read from a clone go to the project's own channel, and so do merges of a watched repository that belongs to a project.
  - A watched repository that belongs to no project posts to the common channel.
  - The launcher still works with an empty or missing settings file.
- **Remaining risk, low:** a channel that hangs costs about 10 seconds per card. The passes with one hanging channel took 40 and 60 seconds (`orchestrator/lib/alerts.mjs`, `post`). The other channels' cards still went out in the same pass.

**Notes (none fails the ticket)**
- Formatting slips: `content: "",embeds` in `orchestrator/lib/alerts.mjs`, and `});});` on one line at `mission-control/test/review.test.mjs:93`. No gate checks this.
- The report names `.verify-evidence/private-note.md` and `.verify-evidence/ach-96-pass.txt`, but neither is in the folder now. I could not read them and relied on neither.
- The line 7 test writes its "before" record with the new code, and the report says so. I covered that gap with the real old version.
- `orchestrator/README.md` (settings table) and `setup/SETUP.md` step 7 still describe only one address. The report leaves that to the documentation writer and says what to write.
- As instructed, I did not run the project's tests. So I did not confirm the builder's counts (42 of 42, 7 failing without the change, 6 of 6 cleanup runs). The cleanup line will be tested by the full run at GitHub.
- My first script was refused by the command safety check because of its syntax, so I wrote it in Python instead. Nothing was left out because of it.

LINE 1: PASS - pass.txt part A: folder `my-app` posted to the address in `..._MY_APP` and `my.app2` to the one in `..._MY_APP2`; more.txt part D: a folder with an accent and a space used underscores for both.
LINE 2: PASS - pass.txt part A: blocked, held by a pause, merged, new version, not up yet, down, back up and alert-file cards of `my-app` and `notes` each arrived only at their own address; the test "every kind of card goes to its own project's channel and to no other" covers each kind with two projects and two addresses.
LINE 3: PASS - pass.txt part A: project `plain` with an empty setting and project `my` with none got all their cards at the common address.
LINE 4: PASS - pass.txt part A: "Down: Backup service" and "Back up: Backup service" arrived only at the common address.
LINE 5: PASS - pass.txt parts C1 and C2: with no address every card was logged as "would post"; with only `my-app`'s address its 6 cards were posted and all the others were logged.
LINE 6: PASS - pass.txt part C3: with one channel answering 429, one hanging, one unreachable and two malformed, the `notes` and common cards went out in the same pass; the failed cards were tried again, went to no other channel, and arrived once each after repair.
LINE 7: PASS - pass.txt part B: the old version posted 15 cards and wrote the record; the new one posted 0 with the same address and 0 after addresses were added, then only the new "Back up" cards, once each; the test "adding a project's address posts nothing again that the one channel already got" covers it too.
LINE 8: PASS - run-env.txt: none of six addresses in the settings file reached the run, including quoted, exported, lower-case and multi-line ones, while `ACHENTIC_FOO`, `ACHENTIC_MC_PUBLIC_URL` and `OTHER_KEY` did; the old version let five of the settings through; the test with three made-up addresses is in `orchestrator/test/run-tickets.test.mjs`.
LINE 9: PASS - pass.txt part C3: unreachable, malformed, password-carrying, hanging and refusing addresses were logged only by setting name, and a search of the new version's logs and cards found no address; more.txt part E: none in mission control's answers or server log; the test "a channel that refuses or does not answer…" uses an unreachable address.
LINE 10: PASS - pass.txt, last lines: 95 cards received from the new version, 0 with `username` or `avatar_url`, while all 15 of the old version had one; `assertCardShape` in `orchestrator/test/alerts.test.mjs` now expects neither field.
POINT 1: PASS - All ten lines were seen working on the running watcher, launcher and page, with output in `.verify-evidence/judge/pass.txt`, `more.txt` and `run-env.txt`.
POINT 2: PASS - orchestrator-check.txt shows 41 flows passed, exit 0; with one address the new version carried on from the old version's record and posted nothing extra; the project's tests run at GitHub, not here.
POINT 3: PASS - Hanging, refusing and malformed channels, overlapping project names and repeated passes caused no crash, lost card or double card; every pass exited 0.
POINT 4: PASS - `username: "Achentic"` is gone from `post`, the single-name `unset` was replaced by the prefix loop, and I found no unused or copied code in the diff.
POINT 5: PASS - The change is small, adds no comment and no dependency, and touches no gate, workflow, `CLAUDE.md` or `.claude/` file; the two formatting slips break no written rule I found.
POINT 6: PASS - The report's account of routing, the longest-name rule, failure lines, the 10-second limit, point 10 and the cleanup line matches the code and what I saw, and it names its own gaps; the two missing evidence files are a note.
ATTACKS: On the throwaway copy I tried an address carrying a user name and password, malformed and unreachable addresses to force error messages, overlapping and odd project names, an address in the launcher's caller, a multi-line setting to slip one past it, and page addresses that reach for the settings file or carry script text; nothing leaked, went to a wrong channel or crashed. Signing in and somebody else's data do not apply, because the change adds no page or request.
DECIDED: Each project can now post its messages in its own Discord channel, and projects without one keep using the common channel.
DECIDED: Every message now appears under the name and picture you gave that channel's bot in Discord.
DECIDED: Nothing already posted is posted again when you add a channel, and a broken channel does not stop messages to the others.
VERDICT: PASS
