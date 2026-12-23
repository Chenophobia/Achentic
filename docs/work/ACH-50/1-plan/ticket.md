# A ticket that was paused or sent back continues with the work its builder had done

Short name: Paused work is kept
In one sentence: When a builder is cut off by the account's usage limit, its ticket picks up where it was once the limit resets, and no longer starts again from an empty checkout.
Version: fix

## Goal
When a ticket leaves the pipeline without passing (a pause at the account's limit, a block), the orchestrator removes the ticket's checkout. Changes the builder had not committed yet are put into a git stash first, and nothing ever takes them out again. When the ticket continues, it gets a new checkout of its branch and the builder starts with whatever was committed, which on a first try is usually nothing. The work of up to an hour is paid for a second time, and the builder is not told that it ever existed.

After this ticket a ticket that continues, by itself after a pause or through `retry <id> --keep`, starts with everything its builder had changed, and the builder knows that this work is there and that it is unfinished.

## Done-check (must be able to pass or fail)
With a made-up builder, as the existing pipeline tests use one:
1. Side by side: a builder changes two tracked files and adds a new file, commits nothing, and is then paused at the account's limit. When the run continues the ticket, the checkout its builder starts in holds both changes and the new file, byte for byte. On today's code this test fails.
2. The same for a run of one ticket at a time, where the work happens in the clone itself.
3. The same after a block with uncommitted changes, followed by `retry <id> --keep`. A `retry <id>` without `--keep` starts from the base branch as today and does not bring the kept work back.
4. The continued builder is told in its task that work from before the stop is in the checkout, that it is unfinished and unchecked, and where to find it (if it is kept as a commit, the task names that commit). This holds also when no earlier conversation is resumed.
5. When the paused builder's saved output names a session, the entry written for the pause keeps it, and the continue resumes that conversation. When no session was named, or resuming fails, a new conversation starts with the note of check 4.
6. Nothing piles up and nothing needs a person: after a continue that took the kept work back, no stash and no other leftover of that ticket remains. If the kept work lives on the branch as a commit, the branch checks, the gates and the pull request work as before, and the squashed result on the base branch is the same as for a ticket that was never interrupted.
7. Stashes that are already in a clone when this change arrives are left alone.
8. A ticket that passes, and a ticket whose builder left a clean checkout, behave exactly as today. The existing pipeline tests stay green.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The output of the new tests on today's code (failing: the continued checkout is empty) and after the change.

## Known
- Found on 2026-12-23. Two tickets building side by side were paused at the account's limit at 01:12 and 01:21 UTC, 49 and 44 minutes into their first try, with 487 and 255 added lines in 5 and 8 files and nothing committed. At 03:21 the run continued both. Each got a new checkout of a branch without a commit, and a builder that was started with the plain task and no earlier conversation. Eight minutes later both checkouts were still empty of changes. The earlier work was put back by hand: one commit per branch from the stash, then `retry <id> --keep --note`.
- Where: `dropTree` in `orchestrator/lib/pipeline.mjs` runs `git stash push --include-untracked -m "orchestrator <id>"` in the ticket's checkout when it is not clean, then removes the checkout. `leaveBranch` in the same file does the same in the clone for a run of one ticket at a time. No code reads these stashes: `treeFor` and `handle` only check the branch out again. The clone's stash list held six more from earlier pauses and blocks of tickets that are long merged.
- The conversation: both paused builders' saved outputs (`logs/<id>-builder-1.json`) name a session, but the entries written for the pause had no `session`, so the continue had nothing to resume. In `work`, `session` starts as the earlier entry's and a pause returns it as it is; look at where a try's own session is taken over.
- Both halves are needed. A resumed conversation alone would be worse than today: the builder would believe its files are there while the checkout is empty.
- `settle` writes the entry of a paused ticket and `earlier` reads it for the continue; `resume` in `orchestrator/lib/decisions.mjs` is what `retry --keep` calls.
- This touches only the orchestrator. It can be built beside the tickets that work on mission control's page.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-50`. Do not push.
