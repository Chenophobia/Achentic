# ACH-53 design

## Found
- `syncMerging` compares a waiting branch with the clone's base. When the base is behind GitHub, `bringUpToDate` returns "nothing to do" silently. That is the silence.
- `mergeKeepingLog` joins only `docs/ADR.md`; `catchUp` (before a PR opens) merges with plain git. A changelog line goes to the builder.
- `bringUpToDate` switches the main checkout and keeps it there across the gates, so a landing ticket can switch it underneath, and nothing can happen while one build occupies it.
- `git merge-file --union` is unsafe for changelogs: tried, it moved an "Added" line under "Fixed".

## Shapes considered
1. Keep the entry out of ticket PRs and add it through the decision log PR: more PRs, no help for the changelog.
2. Let ready tickets take turns: gives up side by side building.
3. Level the base at every look, join record files in one merge helper, update waiting branches in a side checkout. Chosen.

## Chosen
- Look: fetch GitHub's default branch, level the base when the checkout is free, then per PR: bring up to date when it conflicts or GitHub's new commits touch its files.
- One list in `closing.mjs` of paths that cannot change a result; it decides both "skip the gates" and "no builder, block".
- `mergeKeepingLog` also joins `CHANGELOG.md`, section by section, only when both sides only added lines.
- What is in the way is one field on the ticket entry, `stuck {text, since}`; log, `status` and page read it.

## Removed or simplified
- `bringUpToDate`'s switching of the main checkout (and the race with landing) goes; a throwaway worktree replaces it.
- A conflict update no longer goes through `openPr` again (title, body, auto-merge request); it redoes the log sweep and pushes.
- Two copies of the ancestor test become one helper (an older one stays in `pipeline.mjs`); `decisions.mjs` reuses `ship.mjs`'s `hasBranch`.

## Files
`orchestrator/lib/{ship,closing,pipeline,decisions,check,proc}.mjs`, `orchestrator.mjs`, `mission-control/lib/data.mjs`, `public/index.html`, tests, `tools/verify/flows.mjs`, README, SETUP, `docs/05-unverified.md`.

## Risks
- A project whose check needs files that only exist in the main checkout now fails in the side worktree (ticket worktrees already impose this).
- GitHub's `mergeable` is computed late; a stale CONFLICTING could write one extra begin/end pair.
- With one build at a time the base itself is levelled at the round's end; the waiting branch is still cleared during the round.
