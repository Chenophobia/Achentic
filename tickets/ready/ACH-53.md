# Tickets built side by side both merge by themselves, and a pull request that cannot merge is never left waiting silently

Short name: No stuck merges
In one sentence: Two tickets built at the same time no longer block each other on the decision log or the changelog, and a pull request that cannot merge is brought up to date by the run or shown in mission control instead of waiting without a word.
Version: fix

## Goal
On 2026-12-23 two tickets of one project were built side by side. Both passed their reviews and both pull requests then stood still: no checks, no merge, nothing in the log and nothing in mission control. The owner found the cause by opening the pull request: a merge conflict in `docs/ADR.md`. The owner's words: "there is a merge conflict on the docs ADR, and for some reason these tickets are not picking it up", and: have a ticket "that takes care of the ADR or the pull request being stuck because of merge conflict. And have something that checks that."

Three things went wrong, and all three come back unless they are fixed.

- **The silence.** GitHub starts no checks on a pull request that has a conflict, so the automatic merge never happens. The run looks at waiting pull requests every 30 seconds and does see the conflict, but it compares the branch with the base branch of its own clone. That base was behind GitHub: the decision log's own pull request had merged on GitHub during the round, and the clone only takes that at the start of a round. So every look found the branch up to date, changed nothing and wrote nothing. The first pull request waited nine minutes, until the other ticket's build ended.
- **The clash.** Every ticket adds its entry at the top of `docs/ADR.md`, and in a project with a documentation standard its line at the same place in `CHANGELOG.md`. Two tickets built side by side therefore always conflict once the first is merged. The log is joined by the run at the price of one more round of gates, check and GitHub's checks. The changelog is not joined, so the second ticket goes back to its builder for a whole round because of one line.
- **The waste.** When the run does clear such a conflict, it repeats the gates and the whole check on the build machine, about a quarter of an hour, although nothing but a text file changed. The owner's words: "Are you building the whole thing again when all you did was change the ADR?"

After this ticket, tickets built side by side merge one after the other without anyone's help, without a builder being called for a log or changelog line, and without the build machine testing again what cannot have changed. And whatever keeps a pull request from merging is seen within one look: the run clears it, or it says in the log and in mission control what is in the way, and after a set time the ticket goes back to its builder or is blocked with the reason. A pull request never waits without a word.

## Done-check (must be able to pass or fail)
1. Two tickets are built side by side in a project that keeps the decision log. Both pass. After the first is merged, the second merges without going back to its builder and without anyone's help. `docs/ADR.md` on the base branch then holds both entries, each once, newest first, and no conflict marker.
2. The same in a project that also keeps a `CHANGELOG.md` with a line from each ticket at the same place: after both are merged the file holds both lines, each once, in the section they were written into, and no conflict marker. The second ticket did not go back to its builder for it.
3. A real conflict is still a builder's work: when the two tickets changed the same lines of a source file, the second goes back to its builder as today, and the note names the files in conflict.
4. During a round a commit reaches the default branch on GitHub that the clone does not have (the decision log's own pull request has merged, or a pull request made by hand), and it touches a file that a waiting ticket's pull request touches. At the next look the run brings the clone's base level with GitHub, brings the waiting branch up to date and pushes it. It does not wait for the round to end. One log line names the ticket, the pull request and what was done.
5. The decision log's own pull request is settled during a round as well, not only at the start of one.
6. Bringing a branch up to date repeats the gates and the check on the build machine only when the base brought something that can change their result. When all the base brought is decision log entries, changelog lines, ticket files and work files of merged tickets, the branch is pushed without them, and the log line says that they were skipped and why. When the base brought anything else, they run as today. The paths that count as unable to change the result stand in one place in the code. The checks GitHub runs on the pull request are not touched: they run on every push as today.
7. A look that finds a ticket's pull request in conflict and cannot clear it writes one log line that names the pull request and the files in conflict. The line is written when that state begins and when it ends, not at every look.
8. Mission control shows the same in plain words on the ticket, on the wall and in its pop-up: that its pull request conflicts with the main branch and what the run is doing about it. `status` prints one line for it. Both are gone once the pull request can merge again.
9. A conflict the run could not clear within `ACHENTIC_PR_STUCK_MINUTES` (default 10) sends the ticket back to its builder with the files in conflict named. If the files in conflict are only the decision log, the changelog or work files of merged tickets, no builder is called: the ticket is blocked with the reason, which shows under Needs you and goes out as a Blocked alert like every block.
10. A pull request with the automatic merge asked for that shows no check at all `ACHENTIC_PR_STUCK_MINUTES` after it was opened or last pushed is named in the log and in mission control with exactly that: no checks have started, and since when. A pull request whose checks are running or have passed is never named.
11. Nothing changes for a single ticket whose pull request merges as it does today: no extra round of gates, no extra push, no extra log line.
12. Each of the steps 1 to 10 has a test in the pipeline tests with the stand-in for GitHub. The tests for 1, 2, 4, 6 and 10 fail when the behaviour they prove is switched off. For step 6 there is one test for each direction: skipped when the base brought only such files, run when it also brought one source file. None of the tests depends on how fast the machine is: they pass on the Linux runner of the pull request's checks as they do on the build machine.
13. `orchestrator/README.md` says in its parts on the decision log and on merging by pull request what happens when two tickets meet, what the run does about a conflict, when the gates and the check are repeated and when not, the new setting and what the owner sees. `setup/SETUP.md` lists the setting where it lists the others.

## Proof wanted
- The names of the tests for steps 1 to 10 and their output, and for 1, 2, 4, 6 and 10 the output of the same test with the behaviour switched off.
- For step 4 the log lines of one stand-in run from the conflict to the merge, with their times.
- For step 8 the text the wall and the pop-up show, as the test reads it.

## Known
- The decision log's own pull request is settled by `settleBringOver` in `orchestrator/lib/decisions.mjs`, called only from `runOnce` in `orchestrator/lib/pipeline.mjs` at the start of a round. It is the only place where the clone's base takes that merge.
- Waiting pull requests are looked at by `watchMerging` in `pipeline.mjs` every `prPollMs` (30 seconds): `syncMerging`, then `reconcile` in `orchestrator/lib/ship.mjs`. On `CONFLICTING` it calls `bringUpToDate`, which returns at once when `behindBase` says the clone's base is already in the branch. With a base that is behind GitHub that is always the case, and nothing is logged.
- `bringUpToDate` in `ship.mjs` runs the gates and the check after every merge of the base into a waiting branch, whatever the base brought. The pipeline does the same before a pull request opens (`pipeline.mjs`, "was merged into your branch without conflicts, but the result no longer passes").
- `mergeKeepingLog` in `orchestrator/lib/closing.mjs` joins `docs/ADR.md` (`unionLog`) and drops the work files of merged tickets. Any other file in conflict makes it throw, and `bringUpToDate` then sends the ticket back to its builder. The changelog line is written by the documentation writer (`orchestrator/lib/docs.mjs`), under Unreleased.
- The run of 2026-12-23, from the project's log: first pull request opened 20:08:12, nothing logged until the second ticket's verdict at 20:17:40, base merged into the first branch at 20:17:55, into the second at 20:20:15. What the base had brought was the decision log's own pull request: `docs/ADR.md` and the removal of merged tickets' files, no code.
- The `.github/` folder is protected, so the checks GitHub requires stay as they are. This ticket changes only what the run does on the build machine.
- GitHub starts no `pull_request` workflow while a pull request has a conflict. GitHub's own merge is reported not to follow `merge=union` from `.gitattributes`, although git on the machine does (GitHub community discussion 9288). Do not build on that attribute without proof from a real pull request, which a builder cannot make.
- Ways to get there, the builder's choice: bring the base level at every look; join changelog lines the way the log is joined; keep the entry out of a ticket's pull request and add it through the decision log's own pull request; let ready tickets take turns. The done-check decides, not this list.
- The pipeline test "a failed check and a closed pull request, on two tickets already merging, are both handled at once while a third ticket's build still runs" failed once on GitHub's runner on 2026-12-23 and passed on the build machine. This ticket works in the same code, hence step 12's last sentence.
- A run of another project and mission control read the same code. A going run keeps the code it started with.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-53`. Do not push.
