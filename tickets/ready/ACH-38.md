# A builder who is sent back sees every failure first, not the end of the output

Short name: Failures first
In one sentence: When gates or the check fail, the builder is told every failing line first instead of whatever happened to be printed last.
Version: fix

## Goal
When a ticket's gates or its check fail, the run hands the builder the last 60 lines of the output. A check that runs many flows prints a failing flow where it ran, not at the end. With more than 60 lines after it, the builder gets only lines that say PASS and has to guess. On 2026-12-22 two tickets of another app each used up three tries this way. After this ticket the finding leads with every line that reports a failure, with the lines that belong to it, and then gives the end of the output.

## Done-check (must be able to pass or fail)
New tests go in `orchestrator/test/`. No model calls.
1. An output of 300 lines with `[responsive-phone] FAILED: expected ...` on line 20, five indented detail lines under it, and 280 passing lines after it: the finding holds the FAILED line and its five detail lines, before any passing line. Without the change this test fails.
2. Several failures are all in the finding, in the order they were printed. The failure part is at most 120 lines; when there are more, one line says how many failing lines were left out.
3. A failure line is one that holds FAIL, FAILED, `not ok`, `Error:`, `AssertionError` or the cross mark that `node --test` prints, in any case. A summary such as `0 failed` or `fail 0` is not one. The lines that belong to a failure are the lines after it up to the next line that starts a flow or a test (here: a line that starts with `[name]`, `ok` or `not ok`), at most 20.
4. When nothing in the output looks like a failure (a timeout, a crash without a message), the finding is the last 60 lines, as today.
5. After the failure part the finding holds the last 15 lines of the output, which carry the summary, without repeating a line already shown.
6. Gates (`sh scripts/gates.sh`) and the check are both handled this way, by one function. The same function is used where a failed check of a pull request is shown.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests for steps 1 to 6, each failing without the change.
- In the report: the finding for the example of step 1 before and after.

## Known
- The two findings are built in `orchestrator/lib/pipeline.mjs` with `tail(..., 60)`; `tail` is in `orchestrator/lib/proc.mjs`.
- `relevantLines` in `orchestrator/lib/ship.mjs` already picks failing lines out of a pull request's check log. Move it next to `tail`, widen it to steps 2, 3 and 5, and use it in all three places.
- The check command is whatever the project declares, so nothing may depend on one tool's format beyond step 3. Here a flow prints `[name] PASS` or `[name] FAIL: ...`; another app prints `[name] FAILED: ...`.
- ACH-34 changes when tickets start, in the same file. This ticket only changes how a finding is put together.
- Do not start mission control while you build this, and do not touch `mission-control/`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-38`. Do not push.
