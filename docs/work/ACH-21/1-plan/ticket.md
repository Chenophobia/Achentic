# A ticket reaches the base branch through its own pull request, merged by GitHub when its checks pass

Depends on: ACH-16

## Goal
With the setting on, nothing is merged into the base branch on the machine and nothing is pushed to it. Each ticket that is ready goes to GitHub as its own pull request, GitHub's checks run on it, GitHub merges it with a squash when they pass, and only then does the base branch on the machine move, by taking what GitHub has. Asked for by the owner on 2026-12-20: "I would want them to go through the PRs, and instead of pushing directly, the PR should have like the auto merge".

## Done-check (must be able to pass or fail)
All with the stand-in for `gh` and local repositories, as in `orchestrator/test/publish.test.mjs`. New tests go in `orchestrator/test/`. Every repository a test makes gets its own git identity.
1. The setting is `ACHENTIC_MERGE`, `pr` or `local`, remembered per project in `orchestrator.json` like the base and the gates. Without it, or with `local`, everything behaves as today and the existing tests pass unchanged.
2. With `pr`, a ticket that would be merged today (a PASS verdict with auto-merge, PASS+NOTES with `ACHENTIC_AUTO_MERGE=notes`, or a person's Merge decision) is not merged on the machine. After the usual step that brings it up to date with the base and runs the gates and the check again, its branch is pushed to origin as `agent/<ID>` and a pull request into the base branch is opened: ready, not a draft, titled `<ID>: <ticket title>`, with a body that gives the verdict, the verifier's notes if there are any, and links to the ticket's files on the branch. GitHub is then asked to merge it by itself with a squash once its requirements are met (`gh pr merge <number> --auto --squash`).
3. The ticket's status is then `merging`. The pull request's number and address are kept in the state. `status` prints `<ID>: merging in pull request #<number>`. It is not `review` and it is not a need.
4. A run does not end while one of its tickets is `merging`. It looks at the pull request every 30 seconds, and the waiting file from ACH-10 says which pull request it waits for. Tickets that do not depend on that ticket are built meanwhile.
5. When GitHub has merged the pull request: the base branch on the machine takes origin's base (see 9), the ticket counts as merged exactly as today, tickets that depend on it start in the same run, its worktree is removed as today, and the branch `agent/<ID>` is deleted on origin.
6. When a check on the pull request fails, the ticket goes back to its builder on the same branch, as an attempt, with the name of each failed check and the last 60 lines of its log (`gh run view --log-failed`). After the fix and the usual gates, check and verdict the branch is pushed again and the same pull request is used. Out of attempts: blocked with that reason, pull request left open.
7. When GitHub reports that the pull request cannot be merged because the base moved or it conflicts: the branch is brought up to date with origin's base, the gates and the check run again, and the branch is pushed again. A conflict goes back to the builder as today.
8. When the pull request is closed without a merge, the ticket is blocked with "pull request #<number> was closed without merging".
9. Levelling the base. The base on the machine may hold commits that GitHub lacks: ticket files filed from the inbox and rejection notes. A ticket's branch is cut from the base, so its pull request carries the ones made before it. After a merge, the base on the machine is set to origin's base when their files are identical. When the machine holds later commits of that kind, they are replayed on top of origin's base. A commit whose changes origin's base already holds, because it travelled in a merged pull request, is skipped, not replayed. When that cannot be done cleanly, the base is left exactly as it was, the run stops, and one line says why. Never `git reset --hard` while the base holds a file or a change that origin's base lacks. A test: a ticket filed while another ticket's pull request was open is still on the base after levelling and travels in the next pull request.
10. When nothing is left to build and the base still holds commits GitHub lacks, they are published the way ACH-7 does when `ACHENTIC_PUBLISH` is set. Otherwise one log line names them.
11. No push to the base branch, ever. No force push, except `--force-with-lease` to a ticket's own `agent/<ID>` branch when that branch was started again from scratch. The orchestrator never merges a pull request in any other way than by asking GitHub for auto-merge.
12. When `gh` is missing or not signed in, origin is not on GitHub, the repository does not allow auto-merge, or a `gh` call fails or takes more than 60 seconds: the ticket stays `merging` when its pull request exists and is blocked when it does not, one notice and one log line say exactly what failed and what to switch on, and the next look is five minutes later, never a tight loop.
13. A person's Reject decision on a `merging` ticket closes its pull request with a comment and deletes the pushed branch.
14. With `ACHENTIC_PR_REVIEW` set, the review checklist is posted on the ticket's own pull request.
15. `orchestrator/README.md` and `setup/SETUP.md` describe the setting, what must be on in the GitHub repository ("Allow auto-merge", and a ruleset or branch protection with required checks, because without required checks GitHub merges at once), and that a failing check sends the ticket back.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- Tests for steps 1 to 14, each failing without the change, also passing with `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1`.
- In the report: everything that was only run against the stand-in for `gh`, which is all of GitHub's behaviour. Name the `gh` commands and JSON fields that were assumed, so the first real run can be watched for them.

## Known
- Today a ready ticket is merged on the machine with `git merge --no-ff` and reaches GitHub only when somebody pushes, or through ACH-7's one pull request for a whole run.
- ACH-7 (`orchestrator/lib/publish.mjs`) already calls `gh` with a time limit and has the stand-in `orchestrator/test/fake-gh.mjs`. Extend the stand-in rather than writing a second one.
- Auto-merge must be asked for by the orchestrator itself, with the `gh` login of the machine (`gh pr merge <number> --auto --squash`), never left to a workflow in the repository. A merge that a workflow switched on with its own `GITHUB_TOKEN` starts no workflow on the push to the base branch, so the image a live app is built from would not be rebuilt. The pull request's head branch is always `agent/<ID>`, so a repository's workflows can tell a ticket's pull request from any other.
- Achentic's repository has such a workflow (`.github/workflows/auto-merge.yml`). It is protected and not yours to change. The orchestrator only watches for the merge, whoever made it, and the log line for the merge names who merged (`mergedBy`).
- On 2026-12-20 pull request 23 failed a check on GitHub that passed on the machine. Step 6 is what would have sent that ticket back by itself.
- No agent can reach GitHub from the sandbox. Say plainly in the report what was not run for real.
- Do not touch `mission-control/public/index.html`. Mission control's part is the next ticket.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-21`. Do not push.
