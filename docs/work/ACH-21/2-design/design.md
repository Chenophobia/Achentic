# ACH-21 design

## Found
A ticket merges with `git merge --no-ff` (`decisions.mjs#merge`), from `pipeline.mjs#land`
(auto-merge) or a human's Merge decision. ACH-7's `publish.mjs` pushes a whole-run branch and keeps
one aggregate PR, with a tested `gh` stand-in (`fake-gh.mjs`) and a rebase-based "catch base up to
origin" routine (`doSync`). `state.mjs`'s `waiting.json` is already used by `runAll`'s pause loop.

## Shapes considered
1. Route every ticket through ACH-7's single aggregate PR. Rejected: the ticket wants one PR per
   ticket, its own checks, its own auto-merge.
2. Special-case the per-ticket flow inside `publish.mjs`. Rejected: that module's state is about
   the aggregate branch, not a ticket; mixing them hurts both.
3. A new module owning the per-ticket PR lifecycle, reusing `fake-gh.mjs` and `doSync`'s
   rebase-onto leveling. Chosen.

## Chosen
- `config.merge` (`ACHENTIC_MERGE`, remembered like `base`/`gates`): `"pr"` or `"local"` (default).
- New `lib/ship.mjs`: `shipTicket` (push + open/reuse PR + `gh pr merge --auto --squash`), `syncMerging`
  (polls each "merging" ticket: merged → level the base, mark merged; failing checks or a moved
  base → `resume` or re-push; closed → `blocked`), and the reject-time PR close.
- `pipeline.mjs#land` and the "merge" decision branch on `config.merge` via new
  `decisions.mjs#shipOrMerge`. `runOnce` calls `syncMerging` before the queue. `runAll` treats
  "merging"/"resumed" like "merged", and waits (30s, 5 minutes after a `gh` failure) when idle with
  something merging.
- `review.mjs` posts the checklist on each merging ticket's own PR in `pr` mode.

## Files touched
`orchestrator.mjs`, `lib/pipeline.mjs`, `lib/decisions.mjs`, `lib/review.mjs`, `lib/ship.mjs` (new),
`lib/gh.mjs` (new), `test/fake-gh.mjs`, `test/ship.test.mjs` (new), `README.md`, `setup/SETUP.md`.

## Removed or simplified
`doSync`'s rebase-onto-origin leveling moved into a shared `levelBase` (new `lib/gh.mjs`, with the
`gh`/`defaultBranchOf` helpers duplicated across `publish.mjs`/`review.mjs`) instead of a second copy.

## Risks
No real `gh`/GitHub here: the JSON fields `syncMerging` reads are assumed, not observed; flagged
in the build report.
