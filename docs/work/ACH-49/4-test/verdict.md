## Verdict on ACH-49

The goal is helpers you can talk to, paid from API credit, without disturbing builds or alerts. The change does that against a stand-in for `ant`. I found no failure, only four small notes.

### What I ran
- **Gates:** `sh scripts/gates.sh` gave 625 pass, 0 fail, `gates: ok`.
- **Project check:** I read the orchestrator's run instead, because Chrome cannot start here. It is newer than the last commit and says `drive: 53 flow(s) passed`.
- **Texts:** all 30 paragraphs in the ticket match the files, and so do all eleven table rows.
- **Command line, as real processes:**
  - I ran `list` and `ask`, with a ticket, an unknown name and no key file.
  - Ten kinds of failed run were each saved with a reason and a cost, and none was retried.
  - Six asks in a row got budgets of 100, 100, 100 and 15 cents, then a refusal.
- **Private strings:** I put 42 of my own into a finding, a ticket text and a question. None of the 126 got through.
- **Watcher, as real `alerts.mjs --once` processes:** the first pass woke nobody and each event woke a helper once. Alerts went out in under 0.1 s while a helper hung.
- **Mission control on port 7160:** I made 17 calls, including a wrong access word, a foreign origin, broken JSON, an oversized body and odd paths. All were answered correctly.
- **Proofs for steps 8, 9, 11, 12, 13 and 16:** I switched each behaviour off in memory and its test failed. The unchanged control passed.
- **This repository's real history:** `/api/recent` took 0.24 s, and its times matched the existing merge lookup on 25 of 25 tickets.

### Notes, none blocking
1. **Windows line endings:** a helper file that has them and also puts `wakes:` on its own indented line is silently read as `ask` (`orchestrator/lib/helpers.mjs`, `field`). The documented one-line form works with either line ending.
2. **Short connection loss:** three failed looks in a row end a run. That took 6.4 s, and the run is booked at its full budget although the session may still finish.
3. **Two lookups for one question:** `arrived()` in `mission-control/lib/recent.mjs` closely resembles `merge()` in `data.mjs`.
   - The new one is right in two cases where the old one is not: when an older ticket branch is checked out, and when a verdict was edited later.
   - `merge()` could adopt it in a later ticket.
4. **Key file listed twice:** with the default home, the sandbox's secret list names the key file as `~/…` and as a full path. This is harmless.

### What I could not check
- Anything on Anthropic's side, a real `ant`, a real `gh repo view`, or the watcher under launchd. The build report says the same.
- The merged event with real GitHub data. I saw it only through the author's tests with a stand-in `gh`.
- The process list, which the sandbox blocks. I waited for or stopped everything I started, no port from 7160 to 7169 is listening, my temporary folders are gone and the checkout is clean.
- My first server start ignored the port I gave it and tried 4400. That port was taken, so it exited and disturbed nothing.
- Some shell commands were refused, so I used the project's own test harness for temporary folders.

CHECK done-check 1: PASS - All eleven texts, the briefing, the table values and both environments match the ticket, and only Scout uses the open one.
CHECK done-check 2: PASS - A twelfth file I invented was found, created on the next sync and answered a question with no code change.
CHECK done-check 3: PASS - The one-line `wakes` setting was obeyed, and files with a wrong word or no name were refused by name while the others worked.
CHECK done-check 4: PASS - Real `list` and `ask` runs printed what is asked for, `--ticket` added text, finding and history, and an unknown name listed the names and exited 1.
CHECK done-check 5: PASS - Two asks caused one `apply`, a second sync sent nothing, and the lock file was only in the home folder.
CHECK done-check 6: PASS - Saved answers had the headline removed from the text, or the first sentence as headline when the line was missing.
CHECK done-check 7: PASS - Runs that hit the budget, failed, waited for approval or ran out of time were saved as failed with a reason and a cost and started only once.
CHECK done-check 8: PASS - The `ant` process got only PATH, HOME and the key, no saved file held the key, and the tests fail when the key is leaked.
CHECK done-check 9: PASS - The key file is on the sandbox's secret list, and the test fails when it is taken off.
CHECK done-check 10: PASS - Without the key file `ask` gave one line naming it and exited 1, and the passing test shows events skipped with one log line.
CHECK done-check 11: PASS - Budgets fell from 100 to 15 cents and then nothing started, and an unfinished run counted as its full dollar.
CHECK done-check 12: PASS - Real watcher passes woke nobody first and then once per event across restarts, and the author's test shows merges of one pass together.
CHECK done-check 13: PASS - The existing watcher carried the events and posted two alerts in under 0.1 s each while a helper hung.
CHECK done-check 14: PASS - The stand-in Discord received only the blocked alerts and nothing from a helper.
CHECK done-check 15: PASS - The message held the facts asked for, and an oversized one was cut to 59,938 characters and said how much was missing.
CHECK done-check 16: PASS - None of my 42 private strings got through in any of three places, and the test fails without the scrubber.
CHECK done-check 17: PASS - The public project was named with its address and the private one appeared only in the ticket facts.
CHECK done-check 18: PASS - The new addresses answered correctly on a real server, kept the access word and refused foreign, malformed and oversized requests.
CHECK done-check 19: PASS - The diff changes no page file of mission control.
CHECK done-check 20: PASS - `helpers/README.md` and the setup step cover what is asked, and `doctor.sh` reported both missing items with a check that only tests that the key file exists.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ts-ignore or other escape hatch.
CHECK comments: PASS - A search of the added lines in all `.mjs` files found no comment.
CHECK subtract: PASS - Two `gh pr list` calls became one `mergedPulls`, two page-request checks became one `ownJson`, and the old lock taking was replaced.
CHECK lean: PASS - The one close relative, `arrived()` beside `merge()`, gives right answers in two cases where the old lookup does not, and I found no dead code.
CHECK notes: PASS - The claims I reran from the design note, the build report and the proofs hold, including the described difference between the wall and `/api/recent`.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
