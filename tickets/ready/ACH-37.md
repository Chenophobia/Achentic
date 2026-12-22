# The clone and GitHub stay level by themselves: a merge never stops the run, and a ticket that has not reached GitHub is never thrown away

Short name: Level after a merge
In one sentence: A run no longer stops after a merge just because ticket files had been edited more than once on the machine, and it never throws away a ticket that has not reached GitHub yet.
Version: fix

## Goal
On 2026-12-22 at 00:11 UTC a run stopped itself with "ship: bringing master in line with master after ACH-30 merged would conflict; left master as it was, the run stops", and two minutes later the next run logged "publish: could not bring master back in line with master after the merge". Nothing was wrong: the clone's base branch held nothing that GitHub's default branch lacked. A person had to bring the two level by hand before any ticket could build again. After this ticket the run does that itself, and it stops only when the clone really holds work that cannot be combined with GitHub's.

The opposite fault showed the same night at 05:43 UTC: the run set the clone's base back to GitHub's commit and threw away a ticket file that had not reached GitHub yet. The ticket it lost was this one. After this ticket that cannot happen either.

## Done-check (must be able to pass or fail)
New tests go in `orchestrator/test/ship.test.mjs` and the publish tests, with a scratch origin and a scratch clone.
1. The case of that night. The clone's base holds two commits that edit the same ticket file one after the other, a ticket's branch is cut from it, and GitHub squash-merges that branch. When the run settles the merged pull request: the base ends on GitHub's commit, the log says the ticket was merged as today, and the run goes on to the next ticket. Without the change this test ends with "the run stops".
2. The rule behind it: when merging GitHub's default branch into the clone's base would give exactly GitHub's tree, the clone holds nothing GitHub lacks, and the base is simply set to GitHub's commit. No commits are replayed.
3. When the clone holds work GitHub lacks (a ticket file committed after the branch was pushed), that work is kept on top of GitHub's branch: by replaying it as today, and when replaying conflicts, by a merge of GitHub's branch into the base when that merge is clean. The run goes on. A later settle with such a merge commit in the base works the same way.
4. Only when that merge itself conflicts does the run stop, as today, and the log line then names the paths that conflict (at most ten).
5. Publishing (`publish.mjs`) brings the base level by the same three steps, and its line "could not bring ... back in line" appears only in the case of step 4.
6. The case of 05:43. The publish branch has an older pull request that is merged. A ticket file is committed on the clone's base and has not reached GitHub. A run ends, which pushes the base to the publish branch, and a new run starts. The ticket file is still on the base and the ticket is still in the queue. Without the change the base is set back to GitHub's commit and the ticket is gone.
7. The rule behind it: the start of a run treats the publish branch as merged only when the merged pull request's head commit is the commit the run recorded as published. An older merged pull request of the same branch changes nothing. And whatever the case, levelling never ends with a commit of the base that is neither on GitHub's branch nor on the base any more: the test of step 6 also checks this for a ticket file committed after the push.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests for steps 1 to 5, each failing without the change.
- In the report: the log of the scratch run of step 1 before and after.

## Known
- The levelling is `levelBase` in `orchestrator/lib/gh.mjs`, called from `settleMerged` in `orchestrator/lib/ship.mjs` and from `orchestrator/lib/publish.mjs`. It runs `git rebase --rebase-merges --onto origin/<default> <since> <base>`, with `since` the merge base read before the fetch.
- Why the replay conflicted: the squash on GitHub already held the last text of `tickets/ready/ACH-32.md`, which six commits on the machine had edited one after the other. Replaying the first of them onto the last text cannot work. A file edited in one commit replays as an empty commit and is dropped, which is why this had not shown before.
- What the person did by hand that night, which step 2 makes the run do: checked with `git merge-tree --write-tree <base> origin/<default>` that the result is GitHub's own tree, kept the old base under a backup branch name, and set the base to GitHub's commit.
- How the ticket was lost: `doPublish` (end of a run) pushes the base to the publish branch and records the base's head as published. `doSync` (start of a run) asks GitHub for the newest pull request of that branch in any state. It found one merged a day earlier, took the recorded commit as merged, and ran the rebase from that commit, which had nothing to replay and so moved the base to GitHub's commit. In pull-request mode no pull request is opened for the publish branch, so this happens whenever a run ends and starts again before a ticket's own pull request has carried the ticket files to GitHub. Until this ticket is merged, new ticket files are put on GitHub by a small pull request of their own.
- ACH-34 changes when tickets start, in `pipeline.mjs`. This ticket does not touch that.
- Do not start mission control while you build this, and do not touch `mission-control/`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-37`. Do not push.
