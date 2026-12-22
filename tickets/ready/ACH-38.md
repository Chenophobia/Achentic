# A builder sees what the check says: every failure first, and the check on request while it builds

Short name: Builders see the check
In one sentence: A builder who is sent back is told every failing line first, and a builder can have the project's check run while it builds, so a page ticket no longer burns a whole try for every look at the page.
Version: minor

## Goal
A builder cannot open a browser where it works. The project's check, which drives a real browser, runs only after the builder has finished, outside the builder's sandbox. So on a ticket that changes a page, every look at the page costs a whole try, and what comes back is the last 60 lines of the output, which may hold nothing but lines that say PASS. ACH-27 needed ten tries this way, and on 2026-12-22 two tickets of another app each used up three tries guessing.

After this ticket a builder who is sent back gets every failing line first (part 1), and a builder can ask for the check while it is still building, as often as it needs within a limit, and read the result and the screenshots before it says it is done (part 2).

## Done-check (must be able to pass or fail)
New tests go in `orchestrator/test/`. No model calls: a stand-in for the builder and a stand-in for the check command, as the other pipeline tests have.

### Part 1: every failure first
1. An output of 300 lines with `[responsive-phone] FAILED: expected ...` on line 20, five indented detail lines under it, and 280 passing lines after it: the finding holds the FAILED line and its five detail lines, before any passing line. Without the change this test fails.
2. Several failures are all in the finding, in the order they were printed. The failure part is at most 120 lines; when there are more, one line says how many failing lines were left out.
3. A failure line is one that holds FAIL, FAILED, `not ok`, `Error:`, `AssertionError` or the cross mark that `node --test` prints, in any case. A summary such as `0 failed` or `fail 0` is not one. The lines that belong to a failure are the lines after it up to the next line that starts a flow or a test (here: a line that starts with `[name]`, `ok` or `not ok`), at most 20.
4. When nothing in the output looks like a failure (a timeout, a crash without a message), the finding is the last 60 lines, as today.
5. After the failure part the finding holds the last 15 lines of the output, which carry the summary, without repeating a line already shown.
6. Gates (`sh scripts/gates.sh`) and the check are both handled this way, by one function. The same function is used where a failed check of a pull request is shown.

### Part 2: the check on request
7. While a builder is working, it writes the file `.verify-evidence/check-request` in its checkout. The run sees it within ten seconds, runs the project's declared check in that checkout, outside the sandbox, with the ticket's own ports, exactly as it does after the build, and writes the output to `.verify-evidence/check-result-1.txt`, ending with the line `exit <code>`. It removes the request when the result is written. The next request gives `check-result-2.txt`, and so on.
8. The request file may be empty, which means the whole declared check. It may instead hold one word of letters, digits and dashes, which replaces the last word of the declared check (here: the name of one flow, so `node tools/verify/drive.mjs all` becomes `node tools/verify/drive.mjs phone`). Anything else in the file is refused: the result file then holds one line that says so and `exit 2`, and nothing is run.
9. At most six requests are answered in one try. A seventh gets a result file that says the limit is reached and `exit 2`.
10. A requested check has the same time limit as the check after the build. One that runs out of time is ended with everything it started, and the result file says so.
11. When the builder ends while a requested check is running, that check is ended with everything it started, and the try goes on as today: gates, then the check after the build. The check after the build always runs, whatever was requested before.
12. Nothing is run for a role other than the builder, and nothing is run when the project declares no check.
13. What a builder is told (the text in `orchestrator/lib/agents.mjs` that says the check runs after it): how to ask, where the answer and the screenshots appear, the limit of six, and that on a ticket that changes a screen it asks and reads the result before it says it is done. The shell line for waiting is given, so no builder has to work it out: write the request, then wait until the result file is there.
14. A requested check is in the ticket's live log as one line when it starts and one when it ends, with its exit code, and its time is not counted as time the builder was idle.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests for steps 1 to 14, each failing without the change.
- In the report: the finding for the example of step 1 before and after, and the log of a stand-in try that asked twice.

## Known
- The two findings are built in `orchestrator/lib/pipeline.mjs` with `tail(..., 60)`; `tail` is in `orchestrator/lib/proc.mjs`.
- `relevantLines` in `orchestrator/lib/ship.mjs` already picks failing lines out of a pull request's check log. Move it next to `tail`, widen it to steps 2, 3 and 5, and use it in all three places.
- The check after the build is `check` in `orchestrator/lib/pipeline.mjs`: it runs the declared check in the ticket's checkout with the ticket's ports and writes `.verify-evidence/orchestrator-check.txt`. Part 2 runs the same thing earlier, on request. Use one function for both.
- The project's own tool writes its screenshots into `.verify-evidence/` in the checkout, where the builder can read them. That folder is not committed.
- A builder may only ask for the declared check or one flow of it. The builder can already change what that check does, because the check's code is part of the checkout, so step 8 opens nothing new. It must not become a way to run any other command outside the sandbox.
- The check command is whatever the project declares, so nothing may depend on one tool's format beyond steps 3 and 8. Here a flow prints `[name] PASS` or `[name] FAIL: ...`; another app prints `[name] FAILED: ...`.
- ACH-34 changes when tickets start, in the same file. This ticket changes how a finding is put together and what happens while a builder runs.
- Do not start mission control while you build this, and do not touch `mission-control/`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-38`. Do not push.
