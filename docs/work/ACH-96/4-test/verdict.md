I ran the real watcher (`orchestrator/alerts.mjs --once`), the launcher and mission control against three made-up projects. Small local servers stood in for the Discord channels and the status page, and a fake `gh` stood in for GitHub. The project has no try-out skill, so I worked out how to start things from the README files and scripts. My scripts and their output are in `.verify-evidence/judge/`.

This ticket passed before the last join with master, so I focused on that join and still tried all ten lines again.

**The join**
- The branch now contains the current master (`8c2332d`).
- In `orchestrator/lib/alerts.mjs` both sides are kept: "Breaking bug waits" and "Breaking fix started" still post, now to the project's own channel.
- The removed `besideRound` and `openDraft` code did not come back. Those names are only in ticket texts.
- Mission control is identical to master.

**Blast radius**
- **The fact it is safe because of:** the record of what was posted keeps its shape, so choosing a channel cannot repost anything. I saw this in the running program: the old version posted 25 cards and wrote the record. The new version read that record with two addresses added and posted 0, twice.
- **Cleared:** every caller of `send` names its folder, or none for machine cards. The launcher also works with no address set.
- **Remaining risk, low:** a channel that hangs costs about 10 seconds per card. My two passes with one took 60 and 70 seconds, but the other channels' cards went out in the same pass.

**Notes (none fails the ticket)**
- `content: "",embeds` in `post` in `orchestrator/lib/alerts.mjs` lacks a space.
- The report names `.verify-evidence/private-note.md` and `.verify-evidence/ach-96-pass.txt`, but neither is in the folder now. I relied on neither.
- The settings table in `orchestrator/README.md` and step 7 of `setup/SETUP.md` still describe one address. The report leaves this to the documentation writer.
- The line 7 test writes its "before" record with the new code, as the report says. I covered that with the real old version.
- As instructed, I did not run the tests, so the builder's test counts are not confirmed by me.
- The command checker refused my first scripts because of their syntax, so I rewrote them in Python.

All servers I started are stopped and ports 7310 to 7319 are free.

LINE 1: PASS - new.txt "NEW, new trouble": folder `my-app` posted to the address in `ACHENTIC_DISCORD_WEBHOOK_URL_MY_APP` and `notes` to the one in `..._NOTES`; `channelFor` turns every character that is no letter or digit into an underscore.
LINE 2: PASS - new.txt: blocked, breaking bug waits (pause), breaking fix started, merged, new version, not up yet, down, back up and alert-file cards of `my-app` and `notes` each arrived only at their own address; the test "every kind of card goes to its own project's channel and to no other" covers the same kinds.
LINE 3: PASS - new.txt: project `shop`, whose own setting was empty, got all its cards at the common address; the test for line 3 covers both unset and empty.
LINE 4: PASS - new.txt: "Down: Backup service2" and "Back up: Backup service1" arrived only at the common address.
LINE 5: PASS - new.txt "no address": all 22 cards were logged as "would post"; "only my-app set": its 7 cards were posted and the other 15 were logged.
LINE 6: PASS - new.txt "my-app refuses" and "my-app hangs": cards for `notes` and the common channel went out in the same pass, the failed ones were retried only at `my-app`, and each was accepted once after it recovered.
LINE 7: PASS - new.txt: the old version posted 25 cards and made the record, then the new version with addresses added posted 0 in two passes; the test "adding a project's address posts nothing again that the one channel already got" is there.
LINE 8: PASS - run-tickets.txt: none of the made-up addresses reached the run, including quoted, lower-case, empty and multi-line ones, while `ACHENTIC_FOO`, `OTHER_TOKEN` and `ACHENTIC_DISCORD_OTHER` did; the old version let four through; the test with three addresses is in `orchestrator/test/run-tickets.test.mjs`.
LINE 9: PASS - new.txt "unusable addresses": unreachable, malformed and password-carrying addresses were logged only by setting name, and a search of logs and record found no part of an address; page.txt: none in mission control's answers or server log.
LINE 10: PASS - new.txt last lines: 130 cards received from the new version, 0 with `username` or `avatar_url`, while all 25 from the old version had one; `assertCardShape` in `orchestrator/test/alerts.test.mjs` checks for neither field.
POINT 1: PASS - all ten lines were seen working in the running watcher, launcher and page; output in `.verify-evidence/judge/new.txt`, `run-tickets.txt` and `page.txt`.
POINT 2: PASS - orchestrator-check.txt shows 41 flows passed, exit 0; old.txt and new.txt show the same kinds of card from both versions, and the join kept master's cards; the project's tests run at GitHub.
POINT 3: PASS - refusing, hanging and unusable channels and repeated passes caused no crash, lost card or double card; every pass exited 0.
POINT 4: PASS - `username: "Achentic"` and the single-name `unset` are gone, and the code master removed from `pipeline.mjs` did not return; I found nothing unused or copied in the diff.
POINT 5: PASS - the change is small, adds no comment or dependency, and touches no gate, workflow, `CLAUDE.md` or `.claude/` file; the missing space breaks no written rule I found.
POINT 6: PASS - the report's account of the join, routing, failure lines, the 10-second limit and its own gaps matches the code and what I saw; the two missing evidence files are a note.
ATTACKS: On the throwaway copy I tried an address with a user name and password in it, malformed and unreachable addresses to force error messages, a multi-line setting to slip one past the launcher, a channel that hangs, and page addresses reaching for the settings file (all 404); nothing leaked, went to a wrong channel or crashed. Somebody else's data does not apply, because the change adds no page or request.
DECIDED: Each project can now post its messages in its own Discord channel, and projects without one keep using the common channel.
DECIDED: Every message appears under the name and picture you gave that channel's bot in Discord.
DECIDED: Nothing already posted is posted again when you add a channel, and a broken channel does not stop messages to the others.
VERDICT: PASS
