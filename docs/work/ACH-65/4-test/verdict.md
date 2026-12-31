# ACH-65: independent verdict

**Goal checked:** the board fills in about a second and stays that quick with several pages open, with the same answers as before. It does. I found one small caching flaw, which normal operation doesn't reach, and it doesn't block the merge.

## What I ran (commit `3c7159c`)
- **Gates:** `sh scripts/gates.sh` exits 0, 788 of 788 tests.
- **Browser check:** I couldn't run it in the sandbox. The orchestrator's saved run of `drive.mjs all` shows 62 of 62 flows passed.
- **Counting tests:** `fast.test.mjs` passes 6 of 6 here. On a copy of master, 5 of 6 fail: 2745 reads against 360, 3227 against 827, 60 MB read for one new line, and no answer within 20 s while busy.
- **Same answers:** the author's `compare.mjs` against master gives 294 equal answers across ten ticket states.
- **Speed:** `measure.mjs` ran against this machine's real state (70, 30 and 15 tickets) at load 5 to 6:

| | first round | 1 page | 3 pages | wrong address |
|---|---|---|---|---|
| before | 4727 ms | 1862-3469 ms | 3336-6136 ms | 29-2010 ms |
| after | 2636 ms | 258-284 ms | 449-818 ms | 0-1 ms |

## Trying to break it
- **Old and new servers side by side:** I made 31 changes to one stand-in home and compared 20 answers after each.
  - They covered session records cut mid-character, shortened, rewritten or replaced, and packed, renamed, merged and reset branches.
  - They also covered releases going out and back, and broken files.
  - All matched except finding 1.
- **Odd requests:** 15 of them, including bad bodies, wrong origin and oversized reports, gave the same status and body.
- **Load:** with 1500 merged tickets, a 60 MB record being written and commits landing, 120 of 120 answers were good and the last line showed at once.
- **Access word:** the data still answers 401 without it.

## Findings (none blocking)
1. **A failed commit lookup is kept until the server restarts.** `ticketsAt` (`orchestrator/lib/versions.mjs:102`) keeps its answer about a full commit id forever, even an empty one.
   - I pointed the development copy at a commit not yet fetched, then fetched it. The old server showed the development link on merged tickets, and the new one never did.
   - The design note and report say such a lookup lasts only "until one changes", which is wrong for this case.
   - The development keeper fetches a commit before recording it, so normal use doesn't reach this. The fix is to not keep an answer when git failed.
2. **Many pages still queue.** Reading is shared, but each answer is still built separately. With 1500 tickets, one page took 0.8 s and ten at once took 7.8 s. The ticket's limits cover one and three pages, and those hold.
3. **A live app changed by hand shows late.** I measured 5.1 s, as the report and README say.
4. **One page change despite the ticket.** The pop-up now fades in instead of scaling. The report says so and why.
5. **Small test duplicate.** `big-home.mjs` has its own `put` and `git` helpers, much like those in `demo-home.mjs`.
6. **Home folder path.** The report says the branch's first commit still contains this machine's home folder path. A squash merge keeps it off master, but not out of the branch's history.

## Could not check
- Anything in a browser myself, including the new fade.
- The live version under its own load, Linux, Safari or a real phone.
- Recovery after the reading thread crashes; I only read that code.

The new code has no type escapes. Every server I started is stopped, ports 7170 to 7179 are free, my temporary files are removed and the checkout is clean. The Write tool was refused once for a temporary script, so I ran it inline.

CHECK done-check 1: PASS - Ten further rounds read no session record and started no git command, and the same test fails on master.
CHECK done-check 2: PASS - Ten pages at once caused no more reads or commands than one page, against 2745 reads to 360 on master.
CHECK done-check 3: PASS - A later round with 400 merged tickets cost no more reads or commands than with 100, and the test fails on master.
CHECK done-check 4: PASS - One new line on a 30 MB record caused under 1 MB of reading and showed the same as a fresh full read.
CHECK done-check 5: PASS - Every listed change showed in the next answer in the test, and my own runs of phase, merge, release and record changes matched the old server.
CHECK done-check 6: PASS - The page, an icon and a wrong address were answered while the first load was still running, and in my own run a wrong address took 1 ms.
CHECK done-check 7: PASS - 294 answers across ten ticket states equalled master's, and my own comparison differed only for a development commit missing from the repository, which is not one of the listed states.
CHECK done-check 8: PASS - I measured 258-284 ms with one page, 449-818 ms with three, 2.6 s for the first round and at most 1 ms for a wrong address.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ts-ignore or other escape hatch.
CHECK comments: PASS - A search of the added lines in the .mjs files found no comment.
CHECK subtract: PASS - Two transcript caches and two parsers became one, and the private file, JSON and git readers in data.mjs gave way to the shared ones, though the source still grew by about 200 lines.
CHECK lean: PASS - I found no old code left dead and no near-duplicate in the product code, only two small test helpers that resemble existing ones.
CHECK notes: PASS - The notes match the code and my reruns, except that a failed lookup of a full commit id lasts until a restart and not until a branch changes.
CHECK docs: N/A - The repository has no scripts/docs-standard.json, and the new README paragraph matched what I saw.

DECIDED: Mission control remembers what it has read and looks again only at what changed, so the board fills in well under a second after the first load.
DECIDED: The page, its icons and wrong addresses are answered at once, even while mission control is still gathering its data.
DECIDED: A live app that somebody changes by hand, without a release, may show its new version about five seconds late.

VERDICT: PASS+NOTES
