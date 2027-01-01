I ran the real watcher (`orchestrator/alerts.mjs --once`) in the old and new versions. Made-up projects, a fake `gh`, a fake status page and small local servers stood in for GitHub, Uptime Kuma and Discord. There is no try-out skill, so I worked out how to start it from `README.md` and `orchestrator/README.md`. The scripts and their output are in `.verify-evidence/judge/`.

**Blast radius**
- **The fact it is safe because of:** the record of what was posted keeps the same keys and shape, so routing by project cannot repost anything. I proved it by letting the old version write the record and the new version read it: 0 posts, also after addresses were added.
- **Checked and cleared:**
  - A project called `my` next to `my-app` does not catch the other one's alert files.
  - Somebody with only the one address sees no difference.
  - A run still gets its other settings, also with an empty or missing settings file.
- **Remaining risk, low:** a channel that hangs makes a pass take about 10 seconds longer. The other cards still go out.

**Notes (none fails the ticket)**
- The test for line 7 builds its "before" record with the new code and one address, not with a file from the old version. The builder says so. I covered that gap with the real old version.
- Folders that differ only in punctuation share one setting. This follows from the ticket's naming rule.
- `orchestrator/README.md` and `setup/SETUP.md` still describe one address. That is left to the documentation writer, and the report says what to write.
- I did not run the project's tests, as instructed. I read them, and relied on the saved project check (41 flows passed, exit 0). That the new tests fail without the change is the builder's claim; I did not repeat it.

LINE 1: PASS - In pass.txt, folder `my-app` posted to the address in `..._MY_APP`, `my.app 2+0` to `..._MY_APP_2_0` and `Abc9` to `..._ABC9`.
LINE 2: PASS - pass.txt part A: blocked, held by a pause, merged, new version, not up yet, down, back up and alert-file cards of `my-app` and `notes` each arrived only at their own address; the test "every kind of card goes to its own project's channel and to no other" covers the same kinds with two projects.
LINE 3: PASS - pass.txt part A: project `plain`, whose own setting is empty, got all its cards at the common address; in part D a project with no setting at all (`constructor`) did too.
LINE 4: PASS - pass.txt parts A and C: "Down: Backup service" and its "Back up" arrived only at the common address.
LINE 5: PASS - pass.txt part C: with no address all 6 cards were logged as "would post"; with only `my-app`'s address, its card was posted and the other 5 were logged.
LINE 6: PASS - pass.txt part C: with one channel answering 429, one hanging, one unreachable and two malformed, the `notes` and common cards still went out in the same pass; the failed ones were tried again, never posted elsewhere, and arrived once each after repair.
LINE 7: PASS - pass.txt part B: the old version wrote the record after posting 14 cards; the new one posted 0 with the same address, 0 after addresses were added, and then only new events, once each; the test "adding a project's address posts nothing again that the one channel already got" covers it with an equivalent record.
LINE 8: PASS - run-env.txt: six settings with the prefix in the settings file, including quoted, exported, lower-case and multi-line ones, and none reached the run, while `ACHENTIC_FOO` and `OTHER_KEY` did; the old version let five through; a test with three made-up addresses exists.
LINE 9: PASS - pass.txt: unreachable, malformed, user-name-carrying, hanging and refusing addresses were logged only by setting name, and a search of all new logs and cards found no address; page.txt: none in mission control's home page, its overview data or its server log; the test "a channel that refuses or does not answer…" uses an unreachable address.
POINT 1: PASS - All nine lines were seen working on the running watcher and launcher, with output in `.verify-evidence/judge/pass.txt`, `run-env.txt` and `page.txt`.
POINT 2: PASS - orchestrator-check.txt shows 41 flows passed, exit 0; with one address the new version carried on from the old version's record and posted nothing extra.
POINT 3: PASS - Hanging, refusing and malformed channels, odd folder names, overlapping project names and repeated passes caused no crash, lost card or double card; every pass exited 0.
POINT 4: PASS - The ticket names nothing to remove; the single-name `unset` was replaced by the prefix loop, every card goes through the one `post`, and I found no unused or copied code in the diff.
POINT 5: PASS - The change is small, adds no comments and no dependency, and touches no gate, workflow, `CLAUDE.md` or `.claude/` file; the ticket file is identical to master.
POINT 6: PASS - The report's routing, longest-name rule, failure lines and stated limits match what I saw; the hanging channel it lists as not tried behaves as it predicted, with a 10-second limit.
ATTACKS: On the throwaway copy I tried addresses carrying a user name and secret, malformed and unreachable addresses to force error messages, folder names with special characters and the name `constructor`, two projects with overlapping names, and a multi-line setting to slip an address past the launcher; nothing leaked, went to a wrong channel or crashed. Signing in and opening somebody else's data do not apply, because the change adds no page or request.
DECIDED: Each project can now post its messages in its own Discord channel, and projects without one keep using the common channel.
DECIDED: Nothing that was already posted is posted again when you add a channel, and a broken channel does not hold up the others.
DECIDED: The secret channel addresses no longer appear in the watcher's messages and are not passed on to the agents that build tickets.
VERDICT: PASS
