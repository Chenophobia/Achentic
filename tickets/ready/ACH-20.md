# Auto publish never throws away tickets that are merged on the machine

Depends on: ACH-19

## Goal
With `ACHENTIC_PUBLISH` set, the start of a run brings the base branch in line with the default branch without ever losing a ticket that is merged locally and not yet on GitHub. Today the first run after the setting is switched on can do exactly that.

## Done-check (must be able to pass or fail)
All with the stand-in for `gh` and local repositories, as in `orchestrator/test/publish.test.mjs`. New tests go in that file or next to it in `orchestrator/test/`.
1. The latest pull request from the published branch is merged, the orchestrator has no record of a push (nothing from `getPublished()`), and the base branch holds a merged ticket that the default branch does not have: the start of a run changes nothing on the base branch, deletes nothing, and logs one line that says the base holds work the default branch lacks and that it was left alone. The end of that run then pushes and opens a pull request that carries the ticket.
2. Same situation, but the base branch's files are exactly the default branch's files: the base is set to the default branch as today, and the push is recorded.
3. Never `git reset --hard` on a base branch whose files differ from the default branch's files. Proof: a test for step 1 that fails on today's code because the ticket's verdict file is gone afterwards.
4. The published branch on origin is deleted only when it points at the head commit of the merged pull request. A branch that was pushed again after the merge stays.
5. A ticket merged locally after the push, with the pull request merged meanwhile, is still on the base branch afterwards and is the only ticket in the next pull request, also when its branch had merged the base into itself before it was merged (the orchestrator's "brought up to date" step). When the replay cannot be done cleanly the base is left exactly as it was and one line is logged.
6. Everything that works today keeps working: the existing tests pass unchanged.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The new tests, with the output of the test for step 1 failing on today's code.
- The same tests passing with `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1`.
- In the report: anything that was only reasoned about.

## Known
- Today, in `doSync` in `orchestrator/lib/publish.mjs`: when the latest pull request is merged and `state.getPublished()` gives nothing, it runs `git reset --hard origin/<default>`. On 2026-12-20 this would have removed the merged tickets ACH-12 and ACH-13 from the clone if the setting had been switched on in the middle of a batch, because an earlier pull request from the same branch had been merged by hand. The setting was therefore only switched on with the clone level with GitHub.
- The verifier of ACH-7 noted two things that this ticket settles: the published branch is deleted whenever it exists, not only at the merged pull request's head (step 4), and the case of a squash merge plus a later local ticket has no test of its own (step 5).
- `git rebase --onto` without `--rebase-merges` drops merge commits and replays the others one by one.
- Do not touch `mission-control/public/index.html`. Nothing outside `orchestrator/` changes except documentation.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-20`. Do not push.
