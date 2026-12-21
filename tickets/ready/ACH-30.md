# The run watches its waiting pull requests all the time, and says what failed

Depends on: ACH-31
Short name: Pull request watch
In one sentence: A run now notices a failed or merged pull request while another ticket is still being built, and says which test failed.
Version: fix

## Goal
2026-12-21 was the first day tickets went through real pull requests, and three things showed. ACH-25's pull request #32 failed a check on GitHub at 13:42, one minute after the run had started ACH-27, and the run did not look at it again: waiting pull requests are looked at only when a round starts (`syncMerging` in `runOnce`, `orchestrator/lib/pipeline.mjs`), so a pull request that merges, fails or is closed while another ticket builds is noticed only when that build has ended, which can be more than an hour. What the builder is then given is the last 60 lines of `gh run view --log-failed`, which for a test run is the summary, not the failing test. And every 30-second wait for a pull request counts as one of the pauses meant for the account's usage limit.

## Done-check (must be able to pass or fail)
1. While a round builds, the run looks at every ticket whose pull request is open every 30 seconds, and five minutes after gh failed, as it does between rounds today. A pull request that merged is settled at once when that is safe while other tickets build, and otherwise at the round's end; the design note says which and why. A failed check sends the ticket back and a closed pull request blocks it, both at once. Tests with the fake gh prove all three while another ticket's build is still running.
2. A ticket sent back this way joins the queue as today and starts with the next round. Starting it in a free slot of the running round is not part of this ticket; say so in the README.
3. The finding for a failed check names what failed. From the failed log it takes each failing test with its error lines (for TAP output: the `not ok` line and the indented block under it) and up to ten lines around other lines that hold "error" or "FAIL", at most 120 lines in all, with the job's name above them. When nothing of that kind is found it falls back to the last 60 lines. A test uses a log shaped like GitHub's, one line per `<job>\t<step>\t<timestamp> <text>`, with hundreds of `ok` lines, this failure in the middle and a summary at the end, and shows that the finding holds the three lines below and not the summary alone:
   `not ok 40 - starting on 0.0.0.0 also claims 127.0.0.1, so a second process asking for it there gets address in use, and the first still answers`
   `  error: 'listen EADDRINUSE: address already in use 0.0.0.0:39313'`
   `  code: 'EADDRINUSE'`
4. Waiting for a pull request no longer uses up `ACHENTIC_MAX_PAUSES`. It has its own limit, `ACHENTIC_PR_WAIT_MINUTES` (60 by default): after that long without any change in any waiting pull request the run ends and names the pull requests it leaves waiting, and the next run picks them up at its start as today. A test shows that 20 waits of 30 seconds do not end a run whose pauses are set to 2.
5. Words: in pull request mode the log line and the notice for a ticket whose pull request was only opened read "<ID>: pull request #<n> opened, auto-merge requested". The word "merged" appears only once GitHub has merged it (today: "ACH-25: merged: pull request #32 opened, auto-merge requested").
6. `orchestrator/README.md` says all of this where it describes pull request mode, and `docs/05-unverified.md` gets the entry: what was seen on 2026-12-21 and what of this ticket was proved only against the fake gh.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- Each new test failing without the change.
- The project's own check after the build, green.
- In the report: anything that was only reasoned about. None of this can be tried against GitHub from the sandbox.

## Known
- `orchestrator/lib/ship.mjs` holds `syncMerging`, `failureDetail` (the 60 lines), `settleMerged`, `sentBack`, `openPr`; `orchestrator/lib/pipeline.mjs` holds `runOnce` and `runAll` with the pause counting; `orchestrator/test/fake-gh.mjs` is the stand-in for gh.
- A round starts up to `ACHENTIC_PARALLEL` tickets and ends when all of them have ended.
- When the base moves during a round because an earlier ticket was merged, a ticket that becomes ready is first brought up to date with the base and checked again. That already exists; build on it.
- Do not start mission control yourself.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-30`. Do not push.
