# Verdict on ACH-50: PASS+NOTES

**Goal:** a ticket that was paused or blocked continues with everything its builder had changed, and the builder is told that work is unfinished. That holds in every situation the ticket describes. I found three narrow gaps. None of them loses work.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0 with 520 of 520 tests passing.
- **Project check:** I read the orchestrator's run in `.verify-evidence/orchestrator-check.txt`, written at 09:57, after the last commit at 09:47. It shows 51 flows passed, exit 0. I did not run it myself because Chrome cannot start in the sandbox.
- **New tests on master's code:** 20 of the 21 tests in `kept.test.mjs` fail there. All 21 pass on the branch.
- **My own runs:** I drove the real `orchestrator.mjs` in temporary repositories with the made-up builder, one ticket at a time and side by side:

| Run | Result |
|---|---|
| Paused twice in a row, with an edit, a deletion and a new file | All back both times, no stash or extra branch left |
| Two tickets paused side by side | Each got its own work back |
| Blocked, then `retry --keep --note` | Files back, note and warning in the task |
| Blocked, then plain `retry` | Starts from the base; old work only on `stale/` |
| Squash of an interrupted ticket against an uninterrupted one | Identical trees |
| Two older stashes in the clone | Unchanged |
| Real `SIGKILL` while the continued builder ran | Side by side the kept work is restored; one at a time the run waits on a dirty clone, as the report says |
| Merge of a paused ticket while a preview-style checkout exists | Only committed work is merged |
| Real `claude --resume <unknown id>` | Exits 1 without JSON, which is the case the fallback handles |

## What I found
1. **A failed checkout on continue drops the link to the kept work.**
   - **Cause:** when `git worktree add` fails, `treeOrBlock` (`orchestrator/lib/pipeline.mjs:527`) writes the blocked entry without `kept` or `session`. I triggered it by having the branch checked out elsewhere.
   - **After `retry --keep`:** the files are there, but as a commit. The builder is told an earlier attempt is "already committed", not that it is unfinished.
   - **After a refused merge as well:** the work does not come back at all. It stays on `kept/<id>` and nobody is told.
   - **Fix:** carry the earlier entry's `kept` and `session` into that blocked entry. Master already lost the session here.
2. **A documentation writer's leftovers can be kept as the builder's work.** This happens when the writer leaves an uncommitted page in its last round of the last attempt. The final "Still failing" block (`pipeline.mjs:316`) lacks the `others` mark. `orchestrator/README.md` and the design note both say this does not happen. The effect is mild, since the page comes back with a finding about the documentation.
3. **The README's "merging by hand" is ambiguous.** It means the merge button or decision. A plain `git merge agent/<id>` of a stopped ticket does bring the unfinished work in, because the kept commit is the tip of that branch.

**Code against the notes:** apart from finding 2, they match. The report's "11 of 11" and "519" are counts from earlier rounds.

**Subtraction:** the two copies of the stash code became one `stashLeftover`, and `quietGit` was reused. `kept.test.mjs` has its own `setup`, as the other test files here do.

## What I could not check
- A real pause at the account's limit followed by a real resumed conversation.
- A real GitHub pull request.
- The full process list, because `ps` and `pgrep` are blocked. Every command I started has ended, and nothing listens on ports 7170 to 7179. `lsof` shows 11 older `node` processes in test temp folders. The ones I could date are from 21 December, and the rest look like earlier test runs, so I left them alone.

The repository is unchanged, and I removed my temporary repositories.

CHECK done-check 1: PASS - Side by side, both changed files and the new file were back exactly when the paused ticket continued, and the same test fails on master's code.
CHECK done-check 2: PASS - With one ticket at a time in the clone itself, the same files came back, also after a second pause.
CHECK done-check 3: PASS - After a block, `retry --keep` brought the work back and a plain `retry` started from the base without it, both through the real command line.
CHECK done-check 4: PASS - The continued builder's task says the work is unfinished and unchecked and names the commit, also in a new conversation; finding 1 is a rare exception after a failed checkout.
CHECK done-check 5: PASS - The pause entry kept the session and the continue resumed it, and the tests show a missing or unknown session starts a new conversation with the note.
CHECK done-check 6: PASS - No stash, extra branch or unfinished commit was left after a continue, and the squashed tree was identical to that of an uninterrupted ticket.
CHECK done-check 7: PASS - Two older orchestrator stashes, one with the same ticket's name, were unchanged after a pause and a continue.
CHECK done-check 8: PASS - All existing pipeline tests pass within the 520, and a clean pause adds no kept commit and no note about kept work.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ts-ignore or other escape hatch.
CHECK comments: PASS - A search of the added JavaScript lines found no comment.
CHECK subtract: PASS - The two copies of the stash code were merged into one `stashLeftover`, which is now only a net for what is not kept.
CHECK lean: PASS - The change reuses `quietGit`, I found no near-duplicate in the library code, and the remaining stash code is still needed for leftovers that are not kept.
CHECK notes: PASS - The design note and report match the code in my runs, including the kill behaviour, except for the documentation writer case in finding 2.
CHECK docs: N/A - The repository has no scripts/docs-standard.json; findings 2 and 3 name two sentences in orchestrator/README.md worth tightening.

VERDICT: PASS+NOTES
