# ACH-50 build report

## What changed and why
- A paused or blocked ticket's uncommitted builder work is committed on its branch (`kept` in the state entry) instead of
  stashed. The continue undoes that commit, so the checkout is as the builder left it (`pipeline.mjs`).
- A pause now records the try's own session; `result.session` was only taken over after the limit check.
- The continued builder is told the work is there, unfinished and unchecked. A resume that opens no conversation
  is run again as a new one. A resumed pause no longer says "rejected the change" (`agents.mjs`).
- Merging a stopped ticket by hand leaves the kept commit out; `retry --keep` carries its hash (`decisions.mjs`).

## Removed or simplified
The two copies of the stash code are one `stashLeftover`, now only a net for what is not kept.

## Proof
- `orchestrator/test/kept.test.mjs`, new. Before the change, both side-by-side and one-at-a-time:
  actual `{ 'one.txt': 'one\n', 'two.txt': 'two\n', 'new/file.txt': null }`,
  expected `{ 'one.txt': 'half one\n', 'two.txt': 'half two\n', 'new/file.txt': 'new, no newline' }`.
  After: 11 of 11 pass.
- `sh scripts/gates.sh`: `tests 509, pass 509, fail 0`, `gates: ok`.

## Failures and how they were resolved
- A direct run of the whole suite showed failures while the shell reported `no space left on device`; the gates run
  right after it passed all 509.

## Side effects
- Mission control now sees a blocked ticket's kept work as a commit on its branch (preview, diff) until it continues.
- After a failed resume the new conversation does not repeat the arena note.
- Done by one agent, not delegated as the Bug fix playbook asks; no pull request (the orchestrator opens it).

## Not verified
A real limit pause and resumed Claude conversation; what a signed-in `claude` says for a lost session; a kill
between taking the work back and the next stop (loses it, as any killed build does). The project's browser check
was not requested: no screen changed.
