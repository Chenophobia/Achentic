# ACH-50 design

## Found
- `dropTree` and `leaveBranch` stash the builder's uncommitted work; nothing reads a stash back.
- `attemptOnce` takes over `result.session` only after the limit check, so a pause returns the old one.
- A resumed session with no finding would get `retryPrompt` ("rejected the change"), wrong after a pause.
- The arena voids a checkout that holds other changes, so it must not run over restored work.
- `claude --resume <unknown>` exits 1, "No conversation found", no JSON and so no session id.

## Shapes
1. Remember the stash and pop it on continue: stash is shared by all checkouts, pops can conflict, and `retry`/`reject` need their own cleanup.
2. A private ref per ticket: keeps the branch clean, but every path that drops a ticket has to move or delete it.
3. Chosen: commit the work on the ticket's branch, record its hash as `kept` in the state entry, and on continue
   `git reset HEAD~1`, so the checkout is as the builder left it. Gates, "no commit" rule and history behave as
   if never interrupted; `retry`/`reject` carry it into `stale/` with no extra code.

## Rules of 3
- Kept only when the builder's work is at stake. Stops by arena, verifier or documentation writer are marked
  `others` and behave as today (their dirt must not become the builder's).
- Only on the ticket's own branch, never the base.
- A merge in progress keeps both parents, so it is not reset; the note names the commit.
- Merging a stopped ticket by hand first moves the branch off the kept commit: merges committed work only, as today.
  The merge can still be refused later (conflict, push, checks), so the commit goes to `kept/<id>` first and the
  continue brings it back itself, rather than each refusing path having to restore the branch.
- `kept/<id>` pointing at the kept commit is the only sign that a merge moved the branch off it. Only then is the
  work replayed onto a branch that has moved on, and the continue deletes the ref. Any other branch that has moved
  on holds the continued builder's own commits (a killed run), and is left alone.
- A resumed run that never opened a conversation is run once more as a new one.

## Removed or simplified
- The two copies of the stash code become one `stashLeftover`; it is now only a net for dirt that is not kept.
  It stays: in the clone it is what lets the run switch back to the base without destroying anything.

## Files
`orchestrator/lib/pipeline.mjs`, `agents.mjs`, `decisions.mjs`; `orchestrator/test/kept.test.mjs` (new);
`orchestrator/README.md`, `docs/05-unverified.md`.

## Risks
- After a kill: one at a time the dirty checkout waits for a person. Side by side the kept work is restored from
  the recorded commit unless the builder had committed; after a refused merge `kept/<id>` is already gone and the
  builder only has the commit named in its task.
- A second conversation after a failed resume does not repeat the arena note.
