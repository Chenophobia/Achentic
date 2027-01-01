I ran the real watcher (`orchestrator/alerts.mjs --once`), the launcher and mission control against made-up projects. Small local servers stood in for Discord and Uptime Kuma, and a fake `gh` stood in for GitHub. There is no try-out skill, so I worked out how to start things from `README.md` and `orchestrator/README.md`. Scripts and output are in `.verify-evidence/judge/`.

**Blast radius**
- **The fact it is safe because of:** the record of what was posted keeps its keys and shape, so routing by project cannot repost anything. I proved it by letting the old version write the record and the new version read it. It posted 0 cards, also after addresses were added.
- **Checked and cleared:**
  - Projects `my` and `my-app` side by side do not catch each other's alert files.
  - A watched repository that belongs to no project posts to the common channel.
  - A project that is not on GitHub posts to its own channel.
  - The launcher still works with an empty or missing settings file.
- **Remaining risk, low:** a channel that hangs costs about 10 seconds per card. One pass took 40.7 seconds with four such cards. The other channels' cards still went out.

**Notes (none fails the ticket)**
- `orchestrator/lib/alerts.mjs:209` has a missing space in `content: "",embeds`. No gate checks formatting here.
- The report names `.verify-evidence/ach-96-pass.txt` and `.verify-evidence/private-note.md`, but neither is in the folder now. I did not rely on them and made my own proof.
- The line 7 test builds its "before" record with the new code. I covered that gap with the real old version.
- `orchestrator/README.md` (settings table) and `setup/SETUP.md` step 7 still describe only one address. The report leaves that to the documentation writer and says what to write.
- I did not run the project's tests or repeat the builder's claim that they fail without the change. I read them. The saved project check shows 41 flows passed, exit 0.

LINE 1: PASS - pass.txt part A: folder `my-app` posted to the address in `..._MY_APP`, and `my.app2` to the one in `..._MY_APP2`.
LINE 2: PASS - pass.txt part A: blocked, held by a pause, merged, new version, not up yet, down, back up and alert-file cards of `my-app` and `notes` each arrived only at their own address; the test "every kind of card goes to its own project's channel and to no other" covers each kind with two projects.
LINE 3: PASS - pass.txt part A: project `plain` with an empty setting and project `my` with none got all their cards at the common address.
LINE 4: PASS - pass.txt part A: "Down: Backup service" and "Back up: Backup service" arrived only at the common address.
LINE 5: PASS - pass.txt part C: with no address every card was logged as "would post"; with only `my-app`'s address its 4 cards were posted and all the others were logged.
LINE 6: PASS - pass.txt part C: with one channel answering 429, one hanging, one unreachable and two malformed, the `notes` and common cards went out in the same pass; the failed ones were tried again, went to no other channel, and arrived once each after repair.
LINE 7: PASS - pass.txt part B: the old version posted 14 cards and wrote the record; the new one posted 0 with the same address and 0 after addresses were added, then only the new "Back up" cards, once each; the test "adding a project's address posts nothing again that the one channel already got" covers it too.
LINE 8: PASS - run-env.txt: six settings with the prefix in the settings file, including quoted, exported, lower-case, empty and multi-line ones, and none reached the run, while `ACHENTIC_FOO`, `ACHENTIC_MC_PUBLIC_URL` and `OTHER_KEY` did; the old version let five through; the test with three made-up addresses is in `orchestrator/test/run-tickets.test.mjs`.
LINE 9: PASS - pass.txt: unreachable, malformed, password-carrying, hanging and refusing addresses were logged only by setting name, and a search of all logs and cards of the new version found no address; page.txt: none in mission control's home page, overview data or server log; the test "a channel that refuses or does not answer…" uses an unreachable address.
LINE 10: PASS - pass.txt, last line: 86 cards received from the new version, 0 with `username` or `avatar_url`, while the old version sent "Achentic"; `assertCardShape` in `orchestrator/test/alerts.test.mjs` now expects neither field.
POINT 1: PASS - All ten lines were seen working on the running watcher and launcher, with output in `.verify-evidence/judge/pass.txt`, `run-env.txt` and `page.txt`.
POINT 2: PASS - orchestrator-check.txt shows 41 flows passed, exit 0; with one address the new version carried on from the old version's record and posted nothing extra.
POINT 3: PASS - Hanging, refusing and malformed channels, overlapping project names and repeated passes caused no crash, lost card or double card; every pass exited 0.
POINT 4: PASS - `username: "Achentic"` is gone from `post`, the single-name `unset` was replaced by the prefix loop, and I found no unused or copied code in the diff.
POINT 5: PASS - The change is small, adds no comment and no dependency, and touches no gate, workflow, `CLAUDE.md` or `.claude/` file; the missing space at `orchestrator/lib/alerts.mjs:209` breaks no written rule I found.
POINT 6: PASS - The report's routing, longest-name rule, failure lines, 10-second limit and account of point 10 match what I saw; the two evidence files it names are no longer in the folder, which is a note.
ATTACKS: On the throwaway copy I tried addresses carrying a user name and password, malformed and unreachable addresses to force error messages, overlapping project names, an address in the launcher's caller and a multi-line setting to slip one past it, and unknown and script-like page addresses; nothing leaked, went to a wrong channel or crashed. Signing in and opening somebody else's data do not apply, because the change adds no page or request.
DECIDED: Each project can now post its messages in its own Discord channel, and projects without one keep using the common channel.
DECIDED: Every message now appears under the name and picture you gave that channel's bot in Discord.
DECIDED: Nothing already posted is posted again when you add a channel, and a broken channel does not stop messages to the others.
VERDICT: PASS
