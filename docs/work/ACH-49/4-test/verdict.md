## Verdict on ACH-49

The goal is helpers you can talk to, paid from API credit, that never disturb builds or alerts. The change does that against a stand-in for `ant`. I found nothing that blocks it, only small notes.

An earlier verdict in `docs/work` covers the code up to `fcda56b`. After it, only one line group of product code changed: how `/api/recent` dates tickets. I checked that hardest and reran the rest myself. "Prove it works" shaped this: I drove real processes and real project data instead of relying on the report.

### What I ran
- **Gates:** `sh scripts/gates.sh` gave 626 pass, 0 fail, `gates: ok`.
- **Project check:** I read the orchestrator's run, because Chrome cannot start here. It is newer than the last commit and says `drive: 53 flow(s) passed`.
- **Texts:** all 12 texts and all 11 table rows match the ticket.
- **Command line:** I ran `list`, `ask`, `--ticket`, an unknown name, an unknown ticket and a missing key file. Five kinds of failed run were each saved with a reason and a cost, and each started only once.
- **Money:** with runs costing $0.90, the budgets were 100, 100, 100 and 30 cents, then a refusal.
- **Private strings:** I put 23 of my own, each written five ways, into a ticket, a finding and a question. None got through.
- **Watcher:** I ran real `alerts.mjs --once` processes with a hanging helper. Every pass took under 0.15 s and all four alerts went out. Two merges woke the Reporter once, and a restart woke nobody.
- **Mission control on port 7160:** I made 18 requests, including a wrong access word, a foreign origin, broken JSON and an oversized body. All were answered correctly.
- **Lock:** 24 processes took it 900 times with no overlap, and some of them died while holding it.
- **Tests that must fail:** I undid six behaviours in a temporary copy, and the matching tests failed each time. They were the new date rule, the key file on the secrets list, the bare `ant` environment, the daily limit, the event memory and the scrubber.
- **Real project data, read only:** `/api/recent` took 0.25 s. It leaves out LJA-34, which is still waiting on its pull request. The wall already calls that ticket merged, and this change did not cause that.

### Notes, none blocking
1. **A ticket merged by hand can lose its time of day.** This happens when its record still says `review` and it has a decision log entry.
   - `tidy` then records midnight as its merge time, and `/api/recent` now prefers that over the commit. In my run, a 15:00 merge fell behind a 09:00 one.
   - The wall shows the same midnight, and no real ticket on this machine has one. The fix belongs in `mergedAt` in `orchestrator/lib/tidy.mjs`.
2. **Older Achentic tickets still show a later commit's time.** I counted 20 that are more than ten minutes late, where the report says 19. None is among the ten shown.
3. **Similar lookups:** `arrived()` in `mission-control/lib/recent.mjs` is close to `merge()` in `data.mjs` and `landed()` in `closing.mjs`. Each handles cases the others do not, so a later ticket could join them.
4. **One loose sentence in the design note:** it says the wall dates tickets by "log lines first". The wall uses `mergedAt` first when there is one.

### What I could not check
- Anything on Anthropic's side, a real `ant`, a real `gh repo view`, or the watcher under launchd.
- Which test failed on GitHub for pull request #73. The report says this is unknown too.
- The process list, which the sandbox blocks. So I could not check the leftover test process (pid 50487) that the report mentions.
- Two inline scripts were refused for their syntax and one temporary file was refused. I ran the same checks as plainer commands.

I stopped my server and saw it exit. The stand-in processes from the watcher run were gone, nothing listens on ports 7160 to 7169, my temporary files are removed and the checkout is clean.

CHECK done-check 1: PASS - All twelve texts and eleven table rows match the ticket, both environments are as described, and only Scout uses the open one.
CHECK done-check 2: PASS - A twelfth file I invented was listed, sent on the next sync and answered a question with no code change.
CHECK done-check 3: PASS - Changing the `wakes` line switched when a helper speaks, and files with a wrong word, no name or no model were refused by name while the others worked.
CHECK done-check 4: PASS - Real `list` and `ask` runs printed what is asked for, `--ticket` added text, finding and history, and an unknown name listed the names and exited 1.
CHECK done-check 5: PASS - A second sync sent nothing after the first had sent all twelve, and no lock file appeared in the repository.
CHECK done-check 6: PASS - Saved answers had the headline taken off the text, or the first sentence as the headline when that line was missing.
CHECK done-check 7: PASS - Runs that hit the budget, waited for approval, ended in an error or ran out of time were saved as failed with a reason and a cost, and none was repeated.
CHECK done-check 8: PASS - The `ant` process got only PATH, HOME and the key, no saved file held the key, and the passing test shows builds, gates and the check without it.
CHECK done-check 9: PASS - The key file is on the sandbox's list of secrets, and the test fails when it is taken off.
CHECK done-check 10: PASS - Without the key file `ask` gave one line naming it and exited 1, and an event was skipped with one log line.
CHECK done-check 11: PASS - Budgets went from 100 to 30 cents and then nothing started, an unfinished run counted as its full dollar, and 900 lock takes never overlapped.
CHECK done-check 12: PASS - Real watcher passes woke nobody first, then once per event, with two merges together and nothing repeated after a restart.
CHECK done-check 13: PASS - The existing watcher carried the events, and three more alerts went out in under 0.15 s per pass while a helper hung.
CHECK done-check 14: PASS - The stand-in Discord received only the four blocked and merged alerts and nothing from a helper.
CHECK done-check 15: PASS - The message held the facts asked for in order, and an oversized one was cut to 59,938 characters and said how much was left out.
CHECK done-check 16: PASS - None of my 23 private strings, each written five ways in three places, was in what was sent, and the test fails without the scrubber.
CHECK done-check 17: PASS - The public project was named with its address, and the private one appeared only in the ticket facts.
CHECK done-check 18: PASS - The new addresses answered correctly on a real server under the access rule, and the real ten finished last came newest first, with the hand-merge case in note 1 as the one weak spot.
CHECK done-check 19: PASS - The diff changes no page file of mission control, and the orchestrator's run of all 53 flows passed.
CHECK done-check 20: PASS - `helpers/README.md` and the setup step cover what is asked, and `doctor.sh` reported both missing items while only testing that the key file exists.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ts-ignore or other escape hatch.
CHECK comments: PASS - A search of the added lines in the `.mjs` files found no comment.
CHECK subtract: PASS - Two `gh pr list` calls became one `mergedPulls`, two page-request checks became one `ownJson`, `escaped()` is shared, and the old lock taking was replaced.
CHECK lean: PASS - The close relatives of `arrived()` each cover cases the others do not, and I found no code left dead or unneeded.
CHECK notes: PASS - The claims I reran from the design note and build report hold, apart from one loose sentence about the wall and a count of 19 where I got 20.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
