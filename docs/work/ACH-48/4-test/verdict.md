# ACH-48 verdict: PASS+NOTES

**Goal:** an independent verdict on whether every run on a ticket shows the exact model it was billed on, and whether the 5.6 models are the default wherever Achentic runs. Both hold.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0, with 498 of 498 tests passing.
- **The new tests against master's code:** 14 of 42 failed, all of them covering this change. They pass on the branch.
- **Project check:** I could not start Chrome here, so I read `.verify-evidence/orchestrator-check.txt`. It shows 50 flows passed on this head. The flow logs run from 07:32:23 to 07:38:24, about six minutes.
- **Mission control on port 7170, made-up home:** I read every started or finished ticket over HTTP, then added odd records to one.
- **The orchestrator's command line with a fake Claude program:**
  - with no model settings
  - with all six per-role settings plus one short name set by the machine
  - with two tickets side by side
- **`setup/status.sh`:** I ran it with six different settings files.
- **Real history, read only:** 468 recorded runs in two projects.

## What I found
- **The defaults reach every role.** Router, researchers, judge, builder, documentation writer and reviewer all started with both 5.6 names. A machine's own value won for that one name only, and all six per-role settings won over the defaults.
- **The earlier FAIL is fixed.** 58 real builder runs were billed on two models. The page now names the right lead model for all 58, compared with each session's transcript. Going by cost alone would have been right for 12, which matches the build report.
- **Odd records hold up.** Unreadable output, empty usage, an empty model list and an unknown name all show something sensible.

## Notes, none blocking
1. **Some older runs may name another run's helpers or model.** A retry overwrites the saved output, so 124 of the 468 old records now point at a later run's file. The ticket prescribes that file and the report states the limit. No run in a shared file from before 2026-12-23 was wrongly shown as 5.6. New records are not affected.
2. **A small overlap in reading run records.** `lastRuns` in `orchestrator/orchestrator.mjs:87` reads `runs.jsonl` and tolerates broken lines, as `runsOf` in `orchestrator/lib/review.mjs:27` already does. The shared part is one line, but one reader could serve both.
3. **The design note is slightly behind the code.** It describes the defaults as a plain spread, where an empty setting would win. The code treats an empty setting as none, as the report says. The note also omits `transcript.mjs`, which the report admits.
4. **Status hides the models when the settings file fails to load.** If the file uses an unset variable or exits, status prints only "could not be read", without the Claude version or the short names.
5. **An existing crash remains.** A saved output containing only `null` makes the ticket page answer 400. The old code read the same field the same way, so this change did not cause it.

There are no type assertions or other escape hatches, since this is plain JavaScript.

## What I could not check
- A real billed run using the repository's defaults.
- The pop-up in a live browser. I read the two model screenshots and the building one instead, and the names are whole in all three.
- The process list, which the sandbox blocks. My server and command runs all exited, and nothing is listening on ports 7170 to 7189. My temp folders are removed and the repository is unchanged.

CHECK done-check 1: PASS - A command-line run recorded both exact models, costliest first, for router, researchers, judge, builder, documentation writer and reviewer, and the continued builder's test fails on master and passes here.
CHECK done-check 2: PASS - The running page gave "Sonnet 5.6, helpers on Opus 5.6" in both the run row and the crew list, merged the large-context marker and showed an unknown name as it is.
CHECK done-check 3: PASS - Records without models were read from their saved output, and runs with no usable output showed the asked name, over HTTP and in the tests.
CHECK done-check 4: PASS - Working builders, a working reviewer and their helpers showed "Sonnet 5" in words on the running page.
CHECK done-check 5: PASS - The status output printed the Claude program version once, and the project status it calls printed the last builder and reviewer models.
CHECK done-check 6: PASS - The setup guide states all four facts, and its fallback table matches the model choices in the code.
CHECK done-check 7: PASS - The orchestrator's run of ticket-popup passed at 1440x900 and 390x844, both screenshots show both names uncut, and the whole check took about six minutes.
CHECK done-check A: PASS - With no model setting every started Claude program received both 5.6 names, which stand only in orchestrator/lib/models.mjs, and the test fails on master.
CHECK done-check B: PASS - A machine that set only the Sonnet name kept its own value while Opus stayed on the repository's.
CHECK done-check C: PASS - The roles asked for sonnet and opus by default, and all six per-role settings won when set.
CHECK done-check D: PASS - The setup guide names the file, says a new release is changed there by a ticket, and says a machine needs the settings only to differ.
CHECK done-check E: PASS - Status named the model behind each short name and whether it came from the repository or from this machine, also with an empty setting.
CHECK typing: PASS - The change is plain JavaScript and the diff adds no type escape hatch of any kind.
CHECK comments: PASS - The no-comments gate passed and the diff adds no comment to any JavaScript file.
CHECK subtract: PASS - Three copies of the recorded result fields became one function, two output paths became one, and the raw models line in the run row was removed.
CHECK lean: PASS - Nothing is left dead, and the only overlap is one line that reads runs.jsonl much as review.mjs does, which is noted above.
CHECK notes: PASS - The report's claims held when I reran them, and the design note differs only in how an empty setting is handled and in one unlisted file.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

VERDICT: PASS+NOTES
