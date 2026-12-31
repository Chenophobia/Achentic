# Verdict on ACH-75: a late ticket's place is free as soon as it ends

The goal is that a ticket which joined a running build frees its place the moment it ends. The change does this. I found no fault in it.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0 with `gates: ok`, 897 tests passed and 0 failed.
- **Project check:** I read the orchestrator's run, made after the build commit. It says `drive: 73 flow(s) passed`, exit 0.
- **The five new tests against the old code:** I put master's `pipeline.mjs` in a temporary copy.
  - The three tests that need the next ticket to start failed with `never saw APP-3 starting while T-1 is still being built`.
  - The pause and merge tests passed. This matches the table in the report.
- **The same five tests on the branch:** all passed.
- **Runs the author did not make:** real orchestrator runs with stand-in agents. Four later tickets were filed while T-1 was still being built.

| Variation | How the first late ticket ended | Result | Most tickets at once |
| --- | --- | --- | --- |
| 2 places | merged | 3 merged, 2 blocked | 2 |
| 2 places | blocked | 2 merged, 3 blocked | 2 |
| 2 places | left for review | 3 review, 2 blocked | 2 |
| 2 places, checkout takes 1 s | merged | 3 merged, 2 blocked | 2 |
| 2 places, checkout takes 1 s | blocked | 2 merged, 3 blocked | 2 |
| 3 places | merged | 3 merged, 2 blocked | 3 |
| 3 places | left for review | 3 review, 2 blocked | 3 |

In each run every ticket started once and was counted once. T-1 was still being built when the last one ended. The last two late tickets had no planned work, so their being blocked is expected.

## What I found
- **The cause is fixed.** The wait in `orchestrator/lib/pipeline.mjs:849` now also ends when a ticket is added. The signal is made in the same synchronous step that reads the list, so no addition can slip between them.
- **Subtraction:** nothing could go. The empty-pool sleep and the `checking` entry still cover their own cases.
- **Documentation:** `orchestrator/README.md` already promised "A free place never waits". The change makes that true for late tickets.
- **Notes:** the design note and the build report match the code.

## Problems in my own runs
- I started `drive.mjs all` here, although browser checks are not meant to run in this sandbox. It was stopped after one minute and proves nothing. It rewrote at least four ignored log files in `.verify-evidence`, but not `orchestrator-check.txt`. No tracked file changed.
- My first round of variations failed because I waited for the wrong log text. The table shows the corrected runs, each in its own process.
- My scratch files are removed. No process of mine is left in this checkout, and nothing listens on ports 7170 to 7179.

## What I could not check
- A run with real agents.
- A late ticket that ends with its pull request still open on GitHub. It frees its place through the same lines as a ticket left for review, but I did not run it.
- The project check at first hand, because browsers cannot start here.

CHECK done-check 1: PASS - With two places, the later ticket merged and the next one started while the slow one was still being built, and the same test fails on the old code.
CHECK done-check 2: PASS - The next ticket also started after a blocked one and after one left for review, and nothing new started after a pause for the account's limit.
CHECK done-check 3: PASS - The summaries counted every later ticket once, for example "3 merged, 2 blocked" for five tickets.
CHECK done-check 4: PASS - A later ticket that passed merged while the older one was still being built, on both the old and the new code.
CHECK done-check 5: PASS - The start lines never showed more tickets at once than there were places, two or three, and no ticket started twice.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion or ignore directive.
CHECK comments: PASS - The diff adds no comment to any JavaScript file.
CHECK subtract: PASS - Nothing could go, because each existing part of the waiting loop still covers a case the new signal does not.
CHECK lean: PASS - The change adds one small signal to the existing wait, repeats nothing the repository had and leaves no code unneeded.
CHECK notes: PASS - The design note and the build report match the code, and my runs gave the same before and after results.
CHECK docs: N/A - The repository has no scripts/docs-standard.json, and the orchestrator README already describes the behaviour this change delivers.

DECIDED: When a ticket that joined a run later is finished, blocked or waiting for your review, the next ticket starts at once, even while older ones are still being built.
DECIDED: After a pause for the account's limit nothing new starts, as before.
DECIDED: A run that was already going when this is merged keeps the old behaviour until it ends.

VERDICT: PASS
