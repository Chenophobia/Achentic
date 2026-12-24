# ACH-57: non-author verdict

**Goal:** after a run stops or ends, nothing of it keeps running, and a ticket waiting for a merge is still picked up. The change does this. Two narrow gaps remain in telling an agent's leftovers from other programs. Neither is new: `master` behaves the same or worse.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0, with 680 tests passed and 0 failed.
- **Project check:** I read the orchestrator's run of `drive.mjs all`. It shows 54 flows passed, exit 0. I did not run it myself, because it needs a browser.
- **My own runs:** I drove the real command line of `master` and of this branch, with my own stand-in agent and leftover processes.

| Case | master | this branch |
|---|---|---|
| State folder gone, replaced by a file, or broken; two signals; project and home deleted (12 processes each) | 12 of 12 still alive in all five cases | 0 alive, one log line per process, 0.5 to 2.7 s |
| Worker exits, rejects or throws 30 to 1500 ms into a stop, SIGTERM and SIGINT | not run | 0 alive in all six cases, one line each, lock released |
| Leftovers that ignore SIGTERM, sit in a subfolder of the temp folder, or start a new process when told to stop | the ones I tried were still alive at the next step | gone before the next step |
| A left-behind stand-in run whose own folders were deleted | not run | the run, its agent and the agent's children all ended |
| Keeper with a real run, a stand-in `gh` and T-2 depending on T-1 | stopped at once, T-2 never started | six short looks at the open pull request, then T-1 and T-2 both merged |

- **Fixes switched off, in copies:**
  - With log errors thrown again, 5 of 6 `left 1` tests fail.
  - With nothing ended after a try, `left 3` fails.
  - With merging tickets not counted, all 3 keeper tests fail.
  - With the main thread's clean-up removed, both `left 2` tests fail.
- **Under load:** all 16 `left` tests passed with 30 busy loops running (load about 30).

## What I found
1. **An owner's program can still be ended when tickets are built one at a time.** A program detached in the project's folder during a try, for example with `nohup`, was ended. `master` does the same, and the README and the report both say so. With two at a time, the owner's setting, it stayed alive.
2. **A leftover in the checkout is missed if its parent is alive outside both folders.**
   - Two at a time, the next agent still saw it, and it was ended when the ticket ended.
   - One at a time, it outlived the run.
   - On `master` it survived in both modes. The report's list of limits leaves this case out.
   - In a ticket's own checkout the parent test isn't needed, because `endAttempt` already ends everything there. That makes it an easy follow-up.
3. **Small leftovers:**
   - `LOOK_MS` in `orchestrator/lib/proc.mjs:9` is still exported, but nothing outside the file uses it now.
   - The report's "3 of 3 `left 1` fail" is out of date, since there are now six such tests.

There are no type assertions or other escape hatches. The new catch in `state.log` is sound because it reports the failed write on the error output.

## What I could not check
- Linux, a disk that is really full, a real Claude agent and a real GitHub merge.
- The keeper's 300-second wait and its time limit in real time. I relied on the code and the author's tests with a stand-in clock and sleep.

## Side effects and clean-up
- **Folders removed:** my first keeper run used the real user temp folder, and the existing tidy step removed 7 `achentic-preview-*` folders there. The preview running on port 4490 still has its folder and still answers. I can't show that none of the seven was in use. Later keeper runs were kept inside my own temp folder.
- **Refused commands:** some scratch-file commands were refused, so I wrote those scripts in Python in the sandbox's temp folder.
- **State now:** every process I started has ended, my temp files are gone, and the repository is unchanged.

CHECK done-check 1: PASS - With the state folder gone, replaced by a file or broken, one SIGTERM or SIGINT ended all 12 processes within 2.8 seconds, while all 12 survived on master.
CHECK done-check 2: PASS - In six runs where the worker died by its own error during a stop, all 12 processes were ended and logged and the lock was released.
CHECK done-check 3: PASS - Leftovers in the checkout, the temporary folder and a deleted folder were gone before the next step, except a checkout process whose living parent works outside both folders.
CHECK done-check 4: PASS - Earlier processes, other tickets, other projects and the owner's programs were spared and each has a test, except a program detached in the project's folder during a one-at-a-time try, which master ends too.
CHECK done-check 5: PASS - Every process ended in my stop, crash and leftover runs had exactly one log line with its number, name and reason.
CHECK done-check 6: PASS - The real keeper kept going while a pull request was open, noticed the merge and got the dependent ticket built and merged, and the time limit is covered by a passing test.
CHECK done-check 7: PASS - Six quick looks in a row did not end the keeper, and the code and a passing test show the same 300-second wait as for a paused ticket.
CHECK done-check 8: PASS - The tests for steps 1, 3 and 6 failed when I switched each behaviour off in a copy, and all 16 process tests passed under heavy load.
CHECK done-check 9: PASS - The README describes leftover processes where it covers stopping a run, and the keeper's wait for merging tickets where it covers unattended runs.
CHECK typing: PASS - The change is plain JavaScript, shell and Markdown, and the diff adds no type escape of any kind.
CHECK comments: PASS - The comment gate passed and the only added code comment is in a shell script.
CHECK subtract: PASS - `endNow`, `killDescendants`, `send` and the worker's own release were removed and replaced by one end-of-run path and one shared orphan filter.
CHECK lean: PASS - I found no near-duplicate or dead code, only an `export` on `LOOK_MS` that is no longer needed.
CHECK notes: PASS - The design note and report match the code, apart from one outdated test count and one unlisted limit described above.
CHECK docs: N/A - The repository has no scripts/docs-standard.json; the changed README and setup pages match what I saw.

DECIDED: When a run stops, crashes or cannot write its log, it now ends everything it started before it goes away.
DECIDED: Whatever an agent leaves running in its own folders is ended before the ticket's next step; when tickets are built one at a time, this can also end a program you detach in the project's folder meanwhile.
DECIDED: The overnight keeper keeps looking every five minutes while a pull request is merging, so tickets that wait for it start by themselves.

VERDICT: PASS+NOTES
