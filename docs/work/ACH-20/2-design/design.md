# ACH-20 design

## Found

`doSync` in `orchestrator/lib/publish.mjs`, on finding the published PR merged:
unconditionally deletes `origin/<publish>` if it exists, then does
`git reset --hard origin/<default>` whenever `state.getPublished()` has no
recorded sha. That reset throws away any local commit on `base` that isn't
also on `origin/<default>` — exactly the ACH-12/ACH-13 loss described in the
ticket. `state.getPublished()` is empty whenever the setting is freshly
turned on, even if GitHub already shows an earlier PR from the same branch
merged by hand.

## Shapes considered

1. Track a `dirty` flag on state and skip sync once. Rejected: another state
   field to keep in sync with reality; the git trees already say whether
   base and default agree.
2. Compare `base` and `origin/<default>` by commit (`rev-parse` equality).
   Rejected: a locally-rebuilt identical tree can have a different commit
   than origin even when the files match; the ticket's done-check speaks of
   file equality, not commit equality.
3. Compare file trees (`git diff --name-only`) between `base` and
   `origin/<default>` before ever resetting. Chosen: directly answers "does
   base hold anything default lacks", matches the done-check's own wording,
   needs no new state.

For the branch-deletion safety (done-check 4): compare the live
`origin/<publish>` tip against the sha the orchestrator itself recorded as
pushed (`state.getPublished().sha`), not a new `gh` field. That sha is
exactly what went into the merged PR; if the tip moved since, something
pushed to the branch again and it must stay.

For the replay (done-check 5): add `--rebase-merges` to the catch-up
rebase. Plain `--onto` drops merge commits from the replay instead of
recreating them; this repo's own tickets land as merge commits (see
`git log`), so a ticket branch that merged the base into itself before
landing needs that shape kept, not flattened into loose commits.

## Removed or simplified

The unconditional delete-then-reset block is replaced, not extended: the
reset only runs after the file-equality check, and now shares `since` with
the deletion check instead of computing a second, separate gh-side signal.
Net code size is about the same; nothing further here could go — the
publish/sync split already has no other duplication.

## Files touched

- `orchestrator/lib/publish.mjs` — `doSync`'s merged-PR branch.
- `orchestrator/test/publish.test.mjs` — new tests for done-checks 1, 2, 4, 5;
  a new `handMerge` helper (not an extension of `squashMerge`) sets up the
  "merged by hand, no recorded push" shape the new tests need. The deletion
  check compares against `state.getPublished().sha`, not a head sha carried
  by either helper.

## Risks

- `--rebase-merges` changes nothing when there are no merge commits to
  replay (the common case), but a genuine conflict inside a recreated merge
  still aborts and logs, same as today — covered by the existing conflict
  test, not a new behavior.
- The file-equality check adds one `git diff` call per merged-PR sync; cheap,
  read-only.
