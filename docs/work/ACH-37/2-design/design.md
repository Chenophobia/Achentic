# ACH-37 design

## Found
- `levelBase` (`orchestrator/lib/gh.mjs`) only ever replays commits with `git rebase --rebase-merges --onto`. A squash merge on GitHub can already hold the exact final text of a file the base edited several times before the branch was cut; replaying the first of those edits onto that final text has no base to apply against and conflicts, even though the base holds nothing GitHub lacks.
- `doSync` (`orchestrator/lib/publish.mjs`) treats *any* pull request in state `MERGED` for the publish branch as "this just merged", and runs `levelBase` from the recorded `since`. It never checks that the merged pull is the one whose head is `since`. An older, already-settled merged pull with the same head branch name matches too, and when the base equals `since` exactly (nothing committed after the last push), the rebase replays zero commits and lands the base on GitHub's commit, discarding whatever the base held.

## Shapes considered
- Catch the rebase conflict and fall back to a merge only. Does not address the real question ("does the base hold anything new at all"), and still risks the same false "merged" match in `doSync`.
- Thread a `headRefOid` check into `doSync` alone, leave `levelBase`'s rebase-only strategy. Fixes the 05:43 fault but not the 00:11 one, which is a separate root cause.
- Chosen: make `levelBase` check first, with `git merge-tree --write-tree`, whether merging the default branch into the base would yield exactly the default branch's own tree (base holds nothing new) — if so, reset, no replay. Otherwise replay what's new by rebase, and if that conflicts, fall back to an actual merge of the default branch into the base; only a conflicting merge stops the run, and it now names the conflicting paths. Separately, gate `doSync`'s merged-pull handling on the merged pull's `headRefOid` matching the recorded `since` (when one is recorded), so an older merged pull of the same branch name is ignored.

## Files touched
- `orchestrator/lib/gh.mjs` — `levelBase`.
- `orchestrator/lib/ship.mjs` — `settleMerged` (new `levelBase` return shape, conflict paths in the log line).
- `orchestrator/lib/publish.mjs` — `doSync` (same return shape; `headRefOid` guard).
- `orchestrator/test/fake-gh.mjs` — `pr list`/`pr view` resolve `headRefOid` live while a pull is open, frozen once merged or closed (GitHub does the same).
- Tests: `orchestrator/test/ship.test.mjs`, `orchestrator/test/publish.test.mjs`.

## Removed or simplified
`levelBase`'s two branches (`since === undefined` → hard reset, otherwise → rebase) collapse into one path: the tree check now covers the old `since === undefined` reset case too (a first sync with nothing new is also "merging in would yield GitHub's tree"), so that special case is gone from `gh.mjs`. `doPublish`/`doSync`'s own `since === undefined` branch stays, since it answers a different question (never published before) that the tree check alone can't short-circuit.

## Risks
- `git merge-tree --write-tree` needs git ≥ 2.38; already satisfied (2.50.1 here).
- The fallback merge commits onto `config.base` when clean; a later `levelBase` call must still rebase correctly across that merge commit — covered by `--rebase-merges`, already in use.
