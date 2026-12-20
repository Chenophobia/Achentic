# A finished run puts its merged tickets on GitHub as a pull request by itself

## Goal
After a run nobody has to push, open the pull request, mark it ready or tidy up after its merge. A run that works through the night ends with its tickets in a pull request that GitHub can merge.

## Done-check (must be able to pass or fail)
Every step runs against a local bare repository as `origin` and the fake `gh`, with no network. "The default branch" is the default branch of `origin`.

The setting
1. `ACHENTIC_PUBLISH` names the branch on `origin` that the base is pushed to. It is remembered for the project in `orchestrator.json`, as the base and the gates are. `ACHENTIC_PUBLISH=off` turns it off and that is remembered too.
2. With the setting off, or never given, a run pushes nothing, fetches nothing and asks `gh` about no pull request, exactly as today.

At the end of a run (`run` and `run --all`), with the setting on, unless the run did not get the lock
3. When the base holds files that the default branch lacks, the base is pushed to the named branch without force.
4. When no pull request from that branch is open, one is opened into the default branch. Its title names the tickets it carries: "ID: title" for one ticket, "first ID to last ID: N tickets" for several. Its body has a block between the comment lines `<!-- achentic:tickets -->` and `<!-- /achentic:tickets -->` with one line per ticket: id, title, verdict, and a link to the verdict file on that branch.
5. When a pull request from that branch is already open, it is not opened twice. The block is rewritten, and every other line of the body stays as it is.
6. The pull request is ready for review when no ticket is left that a next run could start. Otherwise it is a draft, and the first line of the block names the tickets it waits for. A ticket that is blocked, a ticket that waits for the person, and a ticket held back by one of those do not make it a draft. A later run that ends with nothing left to start marks the draft ready.
7. The review checklists are posted on that pull request. The pull request is found by the published branch, also when the base has another name. `orchestrator.mjs review` and `ACHENTIC_PR_REVIEW=1` find it the same way.
8. When the push is refused, or `gh` fails, or `origin` cannot be reached: one line in the log says what failed and why. Nothing is forced and nothing is tried again in that run. The run's result and exit code are what they would have been.
9. The log gets one line for a pull request that was opened, updated or marked ready, with its number, whether it is ready or a draft, and the tickets.

At the start of a run, with the setting on, when the repository is on the base with nothing uncommitted
10. `origin` is fetched. When the published branch on `origin` is at the head commit of a pull request that was merged, that branch is deleted on `origin`.
11. Squash-merged, nothing else new on the default branch: the base ends at the default branch's commit.
12. Squash-merged, and the default branch also got a change from elsewhere: the base ends at the default branch's commit.
13. Squash-merged, and the base holds a ticket that merged locally after the push: the base ends holding the default branch's files and that ticket's. The end of that run pushes without force and opens a new pull request, and comparing it with the default branch shows that ticket's files only.
14. The pull request is still open and the default branch got a change from elsewhere: the default branch is merged into the base, and the push at the end of the run needs no force.
15. Bringing in the default branch would conflict: the merge is undone, the base is as it was, one line in the log says so, and the run goes on.
16. In none of these cases does the base lose a change that the default branch lacks, and nothing is force-pushed.

Always
17. The orchestrator never merges a pull request on GitHub, never deletes a branch on `origin` other than the published one under the rule in step 10, and never pushes to the default branch.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- Tests for steps 2 to 16, each failing without the change, with a bare repository as `origin` and the fake `gh`.
- `setup/SETUP.md`, "Achentic as a project", and the place where the orchestrator's settings are listed describe the setting, what a run now does by itself, and what still needs a person: pulling the running copy and restarting mission control after the merge.
- In the report: this was not run against GitHub. Say so, and list anything else that was only reasoned about.

## Known
- Today nothing in the orchestrator pushes. `setup/SETUP.md` says merged tickets "reach GitHub when you ask for it". On 2026-12-20 five finished tickets (ACH-1 to ACH-5) sat in a draft pull request until someone marked it ready, and the owner took that for a failed auto-merge. The owner's rule for this machine is that finished tickets merge without anyone stepping in.
- The hand steps this ticket replaces, as they were done for ACH-1 to ACH-5 in the second clone, whose base `master` is also the default branch: `git push origin master:achentic-tickets`; `gh pr create --draft --base master --head achentic-tickets`; `ACHENTIC_BASE=achentic-tickets node orchestrator/orchestrator.mjs review --repo <clone>`; `gh pr ready`; after the merge `git fetch origin && git reset --hard origin/master` and `git push origin --delete achentic-tickets`.
- `.github/workflows/auto-merge.yml` squash-merges a pull request by the owner into `master` once it is not a draft and the required checks pass. It took 25 seconds for pull request 22. After a squash merge the base and the default branch hold the same files under different commits.
- `orchestrator/lib/review.mjs`, `postChecklists`, looks for an open pull request whose head is `{owner}:${config.base}`. In the second clone the base is `master` and the head is `achentic-tickets`, so `review` only worked with `ACHENTIC_BASE=achentic-tickets` set by hand.
- Another project on this machine, learn-japanese-anki, has the base `claude/project-thread-6gxuya` and the default branch `main`. There the published branch would carry the base's own name.
- `orchestrator/test/fake-gh.mjs` and `ACHENTIC_GH_BIN` exist for tests. The builder's sandbox has no network, so no test may need one.
- A pull request's body can carry lines that a person or another tool put above the block, such as who asked for the work. That is why step 5 keeps them.
- Do not change `mission-control/public/index.html` in this ticket. Other tickets are changing that file at the same time. The sentence in the ticket panel that says pushing is done by the person is corrected later.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-7`. Do not push.
