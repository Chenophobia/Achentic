# Verdict on ACH-46

**Goal:** mission control shows a ticket, project or machine as working only while a run works on it. The change does this. I compared `agent/ACH-46` at `fc5057f` with master and changed nothing in the repository.

## What I ran
- **Gates:** `sh scripts/gates.sh` exits 0, with 478 of 478 tests passing.
- **New tests:** all 18 in `lock-holders.test.mjs` pass on the branch. On master's source, 17 of 18 fail with `A-2 building 4`, as the report claims.
- **Project check:** I can't start a browser here, so I read the orchestrator's run of it. It shows 50 flows passed and exit 0, and it was saved after the last commit.
- **Live comparison:** I ran the new and old servers side by side on one made-up home and polled the overview, tickets and workforce answers while real programs held the lock.

| Lock holder | Old page | New page |
|---|---|---|
| Live check | A-2 `building`, run at work, 2 machines (26 of 26 polls) | A-2 merged, run stopped, 0 machines (26 of 26 polls) |
| Error sensor | Same wrong picture (13 of 13) | Correct (14 of 14) |
| Issue intake | Same wrong picture (13 of 13) | Correct (14 of 14) |
| `decide`, real command | Not run | No run, nothing building |

- **Real runs with the fake agent:**
  - A one-ticket run and two tickets side by side both showed as building.
  - Each ticket stopped showing as building once it was merged.
  - A run started by master's orchestrator, which writes only a process id, also showed as a run.
- **Lock:** a run and a non-run program each refuse the lock while the other holds it. With four processes fighting for it, both versions sometimes let two in at once: 346 and 2100 times on master, 15 and 11 on the branch. That weakness is old, and the change does not make it worse.

## Findings (notes, none blocking)
1. **`setup/status.sh:51` still makes the old mistake.** With a non-run program holding the lock, it printed "a run is in progress (lock held by process 40893)". `CLAUDE.md` calls that script "the same picture" as mission control, and the two now disagree. The ticket covers only mission control and this line is unchanged, but the notes don't mention it. Checking for `lock/errand` there would fix it.
2. **The design note slightly understates the unlock gap.** It describes the gap as two file reads. Unlocking can also delete `errand` before `pid`, so a poll in between sees a run. With a program locking and unlocking non-stop, 3% of polls were wrong, or about 6 microseconds per unlock. With a poll every five seconds this hardly matters, and a finished ticket stays Done anyway.
3. **A ticket being merged by `decide` shows as Done while the gates still run.** This follows from done-check 3 and from `statusOf`, which this change does not touch.

## Code and notes
- **Removed:** `alive`, `lockHolder` and `orchestratorRunning` are gone from `data.mjs`. The lock is now read in one place, `state.mjs`.
- **Safe default:** only the run identifies itself, so a future program that forgets to do so won't show as a run.
- **Notes:** apart from finding 2, the design note and build report match the code. Both README edits are accurate.

## Not checked
- The real hourly check against the owner's running mission control.
- The publish step in a live run. I relied on its two named tests.
- The browser flows, beyond reading the saved output.
- A full process list, because the sandbox blocks `pgrep`. All my servers ran inside commands that have ended, nothing listens on ports 7170 to 7179, and I deleted my temp files.

The sandbox also refused some of my command forms, so I used shorter inline scripts that needed no approval.

CHECK done-check 1: PASS - With the live check, error sensor or intake holding the lock, the merged ticket stayed merged in Done on every poll, while master's page showed it as building.
CHECK done-check 2: PASS - Run state, the running count and machines at work matched the no-lock answers on the live server, and the server test comparing both answers passes.
CHECK done-check 3: PASS - Tickets merged during real runs stopped showing as building while the run still held the lock, and nine tests cover merged, rejected and verdict-on-base tickets.
CHECK done-check 4: PASS - A real one-ticket run and a real two-ticket run showed their tickets as building and the project as having a run at work.
CHECK done-check 5: PASS - All five programs are covered by name in passing tests, and a run by master's orchestrator with a pid-only lock still showed as a run.
CHECK done-check 6: PASS - The existing lock tests pass, including the hourly check answering "locked", and a run and a non-run program each refused the other's lock when I tried it.
CHECK typing: N/A - The change is plain JavaScript with no types, assertions or ignore directives.
CHECK comments: PASS - The diff adds no comment to any JavaScript file and the no-comments gate passes.
CHECK subtract: PASS - The duplicate `alive` and `lockHolder` and the wrapper `orchestratorRunning` were removed from `data.mjs` and replaced by one shared reader.
CHECK lean: PASS - The lock is read in one place, and I found no near-duplicate or dead code left by the change.
CHECK notes: PASS - The design note and build report match the code and their test counts reproduce, with only the tiny unlock gap slightly understated.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
