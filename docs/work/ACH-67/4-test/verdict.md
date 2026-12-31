# Verdict on ACH-67: Machine state

**Goal:** the owner sees from any device whether the build machine has enough memory, and what is using it. The change does this. I found no fault that should stop it, only small notes.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0, with 856 tests passed and 0 failed.
- **Memory tests:** `memory.test.mjs` on its own passed 15 of 15.
- **Browser check:** I can't start Chrome in the sandbox, so I read the orchestrator's run, saved at 10:14 after the last commit at 09:54. It passed 70 of 70, including `memory` and `memory-real`. I also looked at four of its pictures: critical at 390 and 1440, no reading at 820, and view-only at 390.
- **My own runs:** I started the real server code in one process on ports 7161 to 7163, with made-up readings every 100 ms. I checked these cases:

| Case | Result |
|---|---|
| Tight, then critical, then a restart | Both entries were still there, and critical went on as one entry |
| View-only copy beside the normal one | Same word, same start time, same history |
| Two copies writing the same history | Readings went on, with no write errors |
| Readings that fail | The age grew to 1206 ms, and the old reading was not passed off as new |
| No judgement from the system | No word, memory in use still given, no error |
| Damaged history file | Recovered at the next reading |
| Access word set | 401 without it, 200 with it |
| Two builds, one with a helper that lost its parent | Each helper counted once, for the right build, and the sum matched |

- **Real Mac, from the orchestrator's evidence:** macOS said 1 and the page said fine. Memory in use was 11.60 GB of bytes against 11.94 from `vm_stat` just after, about 3% apart. The sampler is projected at 0.30% of one core.

## What I found
None of these blocks the merge.
1. From 1401 to 1600 px wide, and on phones, the chip shows only a dot and a word such as "critical", without "Memory". The design note and the report say so, and the spoken label is complete.
2. `runningBuilds` in `mission-control/lib/memory.mjs` has a missing space (`pid,tickets`).
3. The test table in `mission-control/README.md` has no row for `memory.test.mjs`. That table already left out many other test files.

**Code:** there are no new comments, type escapes or packages. The new process list does not repeat the one in `proc.mjs`: that one uses a blocking `lsof` and has no memory sizes.

## What I could not check
- **Tests with the behaviour switched off:** I tried this for steps 5 and 6 in a scratch copy, but the edit was refused. The report says they fail. The assertions I read would catch a removed stale limit or one reading per request.
- **Live readings of my own:** `sysctl` and `ps` are blocked for me.
- **Not seen by anyone:** tight or critical on the real Mac, a real build in the list, ten full minutes of processor use, or a real phone.
- **Clean-up:** I removed my temporary files, the checkout is clean, and nothing listens on ports 7160 to 7169. The sandbox blocks the process list, so the ports are my only proof that nothing is left. My one server run ended by itself.

CHECK done-check 1: PASS - The browser run saw the right word and dot colour on the board and Overview at four widths, and on the real Mac the word matched macOS, which said 1.
CHECK done-check 2: PASS - The browser run opened the details with one press and found every figure asked for, and the pictures show them with the "since" time.
CHECK done-check 3: PASS - The pictures show the build with its agents, then programs, the rest and a total that fits, and my run with two builds added up exactly.
CHECK done-check 4: PASS - In my run the tight and critical entries were still there after a restart, and the pictures show how long each lasted and the tickets being built.
CHECK done-check 5: PASS - A reading every 8 seconds and a page request every 5 stay under fifteen, and the browser run saw "No reading since" with a grey dot when readings stopped.
CHECK done-check 6: PASS - The tests show one sampler for 20 requests and none of them waiting, and the cost on the real Mac is projected at 0.30% of one core from 30 readings, not watched for ten minutes.
CHECK done-check 7: PASS - With no judgement my run still gave the memory in use without an error, and the browser run showed the figure without a colour.
CHECK done-check 8: PASS - In my run the view-only copy gave the same word, start time and history, and the browser run opened its details at three widths.
CHECK done-check 9: PASS - The browser run covered fine, tight, critical and no reading at 1440, 1100, 820 and 390 with finger-sized buttons, though no real phone was used.
CHECK done-check 10: PASS - Only mission control reads the state, and the one orchestrator change is the word `export` on an existing function.
CHECK done-check 11: PASS - `mission-control/README.md` explains the three words and names the source of each number, and these match the code.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ts-ignore or ts-expect-error.
CHECK comments: PASS - A search of the added JavaScript and HTML lines found no comment lines.
CHECK subtract: PASS - The change's own `descendants()` went in favour of the orchestrator's `withFamily`, and `listApps` now builds on the split-out `appFolders`; there was no older memory view to replace.
CHECK lean: PASS - It reuses the existing helpers for run locks, free disk space and process families, and I found no near-duplicate or dead code.
CHECK notes: PASS - The design note and the report match the code and the saved evidence, and they list the known gaps openly.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`.

DECIDED: Mission control always shows whether the build computer's memory is fine, tight or critical, using the Mac's own judgement and not a limit of our own.
DECIDED: When no fresh reading has arrived for fifteen seconds, the colour goes away and the page says since when, so an old reading never looks like a good one.
DECIDED: The memory state is only shown: it sends no alert and never holds back or stops a build.

VERDICT: PASS+NOTES
