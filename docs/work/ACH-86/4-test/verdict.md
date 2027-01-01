## Verdict on ACH-86: the queue starts by itself, and you steer it

The goal is that approved tickets start by themselves, and that the owner can reorder and pause work without losing any. The change does this. I found no fault that loses work, starts a ticket twice or builds during a pause. Three small notes are below.

### What I ran
- **Gates:** `sh scripts/gates.sh` passed with 1002 tests, 0 failures. It took about 14 minutes.
- **Project check:** I can't start a browser here, so I read the orchestrator's run, made after the last commit. All 41 flows passed.
- **Real service and server:** I ran `queue.mjs` and mission control on port 7321 with the repository's fake agent.
  - A ticket in one project was built and merged without a command while the other project was paused.
  - After Resume, the paused ticket was building within 10 seconds.
  - I killed the run and the service mid-build. After I restarted only the service, the ticket continued from its saved work and merged.
- **My own attempts to break it:**

| Attempt | Result |
|---|---|
| A breaking bug and a moved-up ticket arrive during a run | They went next, in the right order |
| Pause while a builder repairs a merge conflict | Nothing merged until Resume, then it merged |
| Pause before the documentation writer | Resume asked the writer, not the builder |
| Gates fail during a pause | The finding was kept and given to the builder |
| Pause with pull request merging, as the owner uses | No pull request opened until Resume; a conflict in an open one started no agent |
| 12 pause and move-up commands at once | None lost |
| One place, two projects | The other project's breaking bug got the next place |
| Waits in a circle, unknown tickets, wrong names | True reasons shown, wrong names refused |

### Notes (none blocks the merge)
1. **A renumbered ticket loses its age.** I filed T-1, renamed it to T-7 with `git mv`, then filed T-3. T-3 came first, because `filedTimes` in `orchestrator/lib/order.mjs` does not count a rename as filing. The ticket still gets built, only later. Adding `--no-renames` to that `git log` should fix it. No ticket here is affected today.
2. **One sentence is out of date.** `orchestrator/README.md:585` says a run ends when "a round merges nothing". My run went on after a blocked ticket and merged the next one.
3. **A small repeat.** `projects()` in `order.mjs` filters project folders the way `alerts.mjs` and `appFolders` already do. It is one line.

The design note and build report match the code. The change adds no type escapes and touches no protected files.

### What I could not check
- macOS loading the service, or a real restart of the machine. I only simulated that by killing the processes.
- The real Claude, a real Discord post, and this machine's own projects.
- The process list, which the sandbox blocks. I stopped the service and server I started, nothing listens on ports 7320 to 7329, and my temporary folders are gone.

The file-writing tool and some shell commands were refused, so my probes ran as inline `node` commands in the temp folder. The repository is unchanged.

CHECK done-check 1: PASS - The real service built and merged a new ticket without a command and again after a hard kill and restart, and the old helper script is gone; a real machine restart was not tried.
CHECK done-check 2: PASS - The test with one ticket of each kind passed, and in my run a breaking bug and then a moved-up ticket that arrived late went next.
CHECK done-check 3: PASS - The running server gave one list over two projects with the builder named and a true reason for each waiting ticket, and the tests cover the yes and release reasons.
CHECK done-check 4: PASS - The tests passed for moving up behind breaking bugs, refusing a locked ticket by name and moving both up in order.
CHECK done-check 5: PASS - Pausing a project, an epic, a ticket and everything held in my runs, with the step finished, the work saved and nothing new started until Resume.
CHECK done-check 6: PASS - A breaking bug in a paused epic waited and the watcher produced exactly one alert on its next look, without a real Discord post.
CHECK done-check 7: PASS - The other project built and merged while the first was paused, and the test with a single shared place passed.
CHECK done-check 8: PASS - Order and pauses are kept in a file that separate processes read back correctly, and the restart tests passed.
CHECK done-check 9: PASS - With two places, a third ticket started right after the first merged while the second was still being built.
CHECK done-check 10: PASS - The test that starts two runs at the same moment passed in my gate run, with one run refused and the ticket built once.
CHECK done-check 11: PASS - All three commands and routes work, and the list and every change answered 401 without signing in.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ignore comment or other escape hatch.
CHECK comments: PASS - The comment gate passed and the diff adds no comment to JavaScript.
CHECK subtract: PASS - The keep-running script, its test and its fake states were removed, and the two kinds of pause share one path.
CHECK lean: PASS - Nothing is left dead, and the only repeat I found is a one-line project folder filter, given as a note.
CHECK notes: PASS - The design note and the build report match the code and name the same limits I saw.
CHECK docs: N/A - The repository has no scripts/docs-standard.json; one outdated sentence in orchestrator/README.md is given as a note.

DECIDED: Tickets now start by themselves through a small service of their own, which has to be installed once after the release.
DECIDED: A pause lets the agent at work finish its step and keeps everything done so far, and nothing is merged by itself until you press Resume, except a merge or pull request that was already under way.
DECIDED: Breaking bugs always go first, then tickets you moved up, then tickets others wait for, then the oldest.

VERDICT: PASS+NOTES
