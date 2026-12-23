# Verdict on ACH-51: ticket work never fills the disk

The change does what the ticket asks. Test runs, checks and Claude programs now clean up their temporary folders, and a nearly full disk stops new tickets with one alert. Nothing I tried broke it badly enough to fail; the notes below are small.

## What I ran
| Run | Result |
|---|---|
| `sh scripts/gates.sh`, empty temporary folder, branch | Green, 544 tests, 50.7 s, **0** entries left |
| The same on a clone of master | Green, 520 tests, 48.4 s, **423** entries left |
| Project check, run by the orchestrator outside the sandbox (I read its output) | 52 flows passed, exit 0 |
| App copies in `X/com.google.Chrome.code_sign_clone`, counted after that check | 7,137, the same number the author reported before it |

Drills the author did not make, most of them through the real `orchestrator.mjs` with a made-up Claude program:

- **Limit set above the free space, one and two tickets at a time.**
  - Nothing started: no state written and no branch made.
  - There was one log line and one alert file.
  - With room again, all three tickets merged, the alert cleared and no folder was left.
- **Disk runs short after the first start.** The first ticket merged and the other two stayed waiting.
- **Orchestrator killed with SIGKILL while its Claude program still worked.** The next run kept the folder, and the run after the program ended removed it.
- **Claude program crashes or runs into the time limit.** No folder was left.
- **A real failed write, forced with a file size limit.**
  - On the branch the run failed with `EFBIG` and the old `state.json` was unchanged.
  - On master the same drill left `state.json` unreadable.
- **Check ended by its time limit, with a stub browser.** No folder was left and the stub was gone.
- **Mission control and `setup/status.sh`.** Both showed the free space and the limit when under it, and no notice or mark otherwise.

## Notes, none blocking
1. **On a phone, the notice covers part of the other screens.**
   - Overview, All tickets and Needs you are pinned at `--top + --tabsh` with z-index 16 (`mission-control/public/index.html:419` and `:434`). The notice sits above them at z-index 28.
   - Only the wall was moved down. The error notice already overlapped this way, but the disk notice can stay for hours.
   - I read this in the CSS and did not see it rendered. The `disk` flow only looks at the wall.
2. **Two log lines instead of one.** When tickets build side by side and the disk runs short mid-run, the line is written twice. The alert is still one file.
3. **Two processes saving `state.json` at the same moment can fail.** They share one `.tmp` name, so one can get `ENOENT`. In a tight loop this hit 23 of 6,000 saves. In practice it needs a hand-typed `retry` in the same instant as a run's save.
4. **`ACHENTIC_MIN_FREE_GB=0` means 10, not off.** The settings tables do not say so.
5. **One sentence in `orchestrator/README.md` is slightly too wide.** It says every check gets its own folder, but the documentation check in `orchestrator/lib/docs.mjs:53` and `:73` does not.

The design note and the build report match the code. The change adds no type escape hatches.

## What I could not check
- A real sandboxed Claude program with its own `CLAUDE_CODE_TMPDIR` and inline settings. `claude --help` confirms `--settings` accepts a JSON string. Watch the first ticket built after the merge.
- Real Chrome, including a failed or killed check with it, because it cannot start in this sandbox.
- A real Discord post of the alert.
- The process list, which the sandbox blocks. I waited for or killed everything I started, ports 7160 to 7169 are free, my temporary folders are removed and the working tree is clean.

## Checklist
CHECK done-check 1: PASS - The full gate run left 0 entries in an empty temporary folder against 423 on master, and the added tests cover a failing and a throwing test.
CHECK done-check 2: PASS - The passing, failing and signalled cases are covered by the gates, and my own check run ended by the time limit left no folder and no browser stub.
CHECK done-check 3: PASS - The app copies still numbered 7,137 after the orchestrator's 52-flow run, the count reported before it, and the flag that prevents copies is set at every browser start; a failed run with real Chrome was not seen.
CHECK done-check 4: PASS - Every Claude program starts through one function that gives it its own folder, and the folder was gone after a pass, a fail, a block, a pause, a crash and a timeout.
CHECK done-check 5: PASS - After a SIGKILL the next run kept the folder while its program lived and removed it once the program had ended.
CHECK done-check 6: PASS - Under the limit the real command started nothing, used no try and wrote one alert, tickets in flight finished, and the next run with room took the rest.
CHECK done-check 7: PASS - The status script marked both disks under the limit, and the page's data and screenshots show the notice only then, with a phone overlap noted above.
CHECK done-check 8: PASS - A real failed write left the old state.json unchanged and the run reported EFBIG, while master's file became unreadable.
CHECK done-check 9: PASS - All 544 tests pass and the gate run took 50.7 s against 48.4 s on master, which is under a tenth longer.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ignore directive or other escape hatch.
CHECK comments: PASS - No new comment was added to JavaScript; one existing comment line in the flows file had its wording updated.
CHECK subtract: PASS - The hand-made temporary folders and their removals in the tests, four copies of running a command line, and the agent-settings.json file went.
CHECK lean: PASS - The alert reuses the existing alert files, the notice reuses the existing banner, and I found no dead code or meaningful near-duplicate.
CHECK notes: PASS - The design note and the build report describe what the code does, and the figures I reran agree with theirs.
CHECK docs: N/A - The repository has no scripts/docs-standard.json, so this does not apply.

VERDICT: PASS+NOTES
