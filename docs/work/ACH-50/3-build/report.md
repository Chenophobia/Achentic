# ACH-50 build report

## What changed and why
- A paused or blocked ticket's uncommitted builder work is committed on its branch (`kept` in the state entry) instead of
  stashed. The continue undoes that commit, so the checkout is as the builder left it (`pipeline.mjs`).
- A pause now records the try's own session; `result.session` was only taken over after the limit check.
- The continued builder is told the work is there, unfinished and unchecked. A resume that opens no conversation
  is run again as a new one. A resumed pause no longer says "rejected the change" (`agents.mjs`).
- Merging a stopped ticket by hand leaves the kept commit out; `retry --keep` carries its hash (`decisions.mjs`).

## After the verifier's FAIL
- A refused merge lost the kept work: the branch was moved off it before the merge was tried. It now gets its own
  branch `kept/<id>` first, and a continue fast-forwards to it, or replays it onto a branch that has moved on
  (`takeBack`). Six tests in `kept.test.mjs` failed before and pass now, on both merge routes.
- A nested repository without commits made `git add -A` fail and the pause went unrecorded. The other work is now
  kept and a failed commit only logs. Two tests, failed before.
- Older than this ticket, seen and not fixed: a hand merge with a review note of an unjudged ticket crashes on the
  pull request route (no `verdict.md` to append to); one at a time, the nested repository itself stays in the clone
  and the run waits for a person.

## After the second FAIL
- `kept/<id>` stayed after a refused merge and a continue. `takeBack` now deletes it once the work is back.
- A run killed after the continued builder committed replayed the old half-work over it, as conflicts. Only work a
  merge moved the branch off (`kept/<id>` points at it) is replayed now.
- An empty nested repository left one empty stash per pause. `stashLeftover` now stashes only when there is a file.
- Seven tests failed before (3 leftover, 2 kill, 2 stash); `kept.test.mjs` is 21 of 21 after. The kill is
  simulated by putting the paused entry back after the continue.

## What a killed run does
- One at a time: the checkout is left dirty on the ticket's branch and the run waits for a person.
- Side by side: the checkout is made anew, so uncommitted work of the killed build is gone. Commits stand. The work
  kept at the stop is restored if the builder had not committed.
- Side by side after a refused merge: it is not restored a second time, `kept/<id>` being gone already. The task
  still names the commit, which git's reflog holds for a while.

## Removed or simplified
The two copies of the stash code are one `stashLeftover`, now only a net for what is not kept.

## Proof
- `orchestrator/test/kept.test.mjs`, new. Before the change, both side-by-side and one-at-a-time:
  actual `{ 'one.txt': 'one\n', 'two.txt': 'two\n', 'new/file.txt': null }`,
  expected `{ 'one.txt': 'half one\n', 'two.txt': 'half two\n', 'new/file.txt': 'new, no newline' }`.
  After: 11 of 11 pass.
- `sh scripts/gates.sh` on the final tree: `tests 519, pass 519, fail 0`, `gates: ok`.

## Failures and how they were resolved
- A direct run of the whole suite showed failures while the shell reported `no space left on device`; the gates run
  right after it passed all 509.

## Side effects
- Mission control now sees a blocked ticket's kept work as a commit on its branch (preview, diff) until it continues.
- After a failed resume the new conversation does not repeat the arena note.
- Done by one agent, not delegated as the Bug fix playbook asks; no pull request (the orchestrator opens it).

## Not verified
A real limit pause and resumed Claude conversation; what a signed-in `claude` says for a lost session; a real
process kill; a real GitHub pull request. The project's browser check was not requested: no screen changed.
