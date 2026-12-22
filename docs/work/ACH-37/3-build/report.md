# ACH-37 report

## What changed and why
- `levelBase` (`orchestrator/lib/gh.mjs`) now checks first, with `git merge-tree --write-tree base origin/<default>`, whether merging the default branch into the base would give exactly the default branch's own tree. If so it resets to that commit directly — no replay — which is the fix for the 00:11 fault: a squash merge that already holds a ticket file's final text no longer conflicts with replaying the base's own earlier edits to that file, because those edits are never replayed. Otherwise it still rebases what the base holds ahead of `since`; if that conflicts it now tries a plain merge of the default branch into the base before giving up, and only a conflicting merge stops the run. It returns `{ sha }` or `{ conflicts }` (at most ten paths) instead of a bare sha-or-undefined.
- `settleMerged` (`ship.mjs`) and `doSync` (`publish.mjs`) read the new `{ sha, conflicts }` shape and fold the conflicting paths into their existing log lines.
- `doSync` also now ignores a `MERGED` pull for the publish branch whose `headRefOid` does not match the `since` the run itself recorded — the fix for the 05:43 fault: an older, already-settled merged pull request of the same branch name no longer triggers levelling (and the branch deletion before it) against an unrelated `since`, so a ticket file sitting on the base, not yet reflected on GitHub, is left alone.
- `orchestrator/test/fake-gh.mjs`: `pr list`/`pr view` now resolve `headRefOid` live while a pull is open (as before, but also checking `origin/<branch>` since the publish branch is never a local branch) and freeze it once the pull is `MERGED` or `CLOSED`, matching how GitHub itself behaves after a branch is deleted or reused.

## Removed or simplified
`levelBase`'s old `since === undefined` branch (a bare hard reset) is gone; the tree check now covers that case too, since a first-ever sync with nothing new on the base is also "merging in would yield GitHub's tree". One fewer special case in `gh.mjs`.

## How I proved it
- Added `orchestrator/test/ship.test.mjs`: "settling a merge does not stop just because the base had edited the same file more than once before the ticket's branch was cut" — two sequential edits to the same file on the base, cut a ticket branch, squash-merge it. Confirmed failing on the old code (`git stash` the fix, rerun: fails with `'merging' !== 'merged'`), passing with the fix.
- Added `orchestrator/test/publish.test.mjs`: "an older, already-merged pull request of the publish branch does not make a run drop a ticket that has not reached GitHub yet" — publishes and merges ACH-1, syncs, then pushes a second, unmerged round and simulates a new run starting while GitHub still only reports the old merged pull. Confirmed failing on the old code (wrong base sha after sync), passing with the fix.
- `sh scripts/gates.sh` — green (341 tests, no comments found).
- Full suite (`node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs`) — 341 pass, 0 fail, run twice.

## Gate failures and how I resolved them
None. Both new tests passed on the first run once the implementation matched the design; no gate failed.

## What I could not verify
- Real `gh pr list --json ...,headRefOid` behaviour after GitHub deletes or reuses a branch name is taken from the ticket's own account of the incident and from GitHub's documented field semantics; it is not exercised against the real GitHub API here, only against the fake.
- `git merge-tree --write-tree` needs git ≥ 2.38; not checked against the machines the orchestrator actually runs on, only against this sandbox's git 2.50.1.
