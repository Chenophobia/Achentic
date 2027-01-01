# All tests run once, at GitHub

## Goal
All tests run at GitHub and nowhere else. The machine is free for building, and no change merges with less proof than before.

## Done-check (must be able to pass or fail)
1. A smooth ticket runs all tests once, at GitHub. Nothing on the machine runs them all: not the builder, not Achentic, not the judge, not the step after another merge. A test with the fake Claude counts the rounds.
2. When the builder is done, Achentic runs the quick checks on the machine: types, linter, unused and copied code, the project's own rules, and the security checks of "Every change is checked for security before it goes in", whichever of the two tickets comes second joins them. They take seconds. Only when they pass does the code go to GitHub, as a draft pull request, and all tests start there.
3. The judge starts at the same moment and does not run the project's tests. Its instructions say so, and that it uses its time for the running app.
4. A failed test at GitHub comes back by itself. The judge is stopped, and the same builder gets the names of the failed tests with the end of their output. It counts as one of the tries of the ticket, together with the no of the checks and the judge.
5. A run at GitHub that was cancelled, ran out of time, or never started is not a pass. It is started once more without costing a try. When that fails too, a run out of time goes to the builder with the slowest tests, and anything else shows the ticket as stuck with the reason. While GitHub cannot be reached the ticket waits and goes on by itself.
6. The pull request stays a draft until the judge has passed the code. It merges only when GitHub's tests are green for exactly the code that will be merged, and the judge passed that code. Each of these two missing alone stops the merge, and a test shows both.
7. When another ticket merged meanwhile, Achentic joins the two on the branch and GitHub runs all tests on the result before the merge. A clash goes back to the builder as today, and the judge looks again when the builder had to change code.
8. Nothing is added to the branch after the tests started, except changed guide pages, a fix, or the joined code. So records and the verdict do not start the tests a second time.
9. A project says where its full round runs: `github` or `machine`. Without a pull request flow, or with a private repository that has not been checked yet, it is `machine`: then Achentic runs the round once after the builder, and the judge still does not repeat it. A change from one to the other works at the next ticket.
10. No test is taken away or checks less, and the report lists the number of tests and the times that were measured. Whether a full round is at least as fast as before is measured outside the locked-down environment before the release, by whoever releases it. (Changed on 1 January 2027: this line asked for half the time. The locked-down environment of the builder and the judge refuses the faster way to list programs, so a time measured there proves nothing, and a full round no longer runs on the machine for a ticket.)
11. The log of a ticket says for every round at GitHub what started it, how long it took and how it ended.
12. The builder's file says it in plain words, and its helper that writes code is told the same: run only the tests and browser flows of what you changed, never all of them. A test that only ran out of time is run alone first, before anybody looks for a fault. A test with the fake Claude finds this in what the builder is given on the first try, after a rejection and after a stop.
13. The ticket template and the project template say nothing else about when to test.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- The rounds and times of one real ticket before and after.
- The pull request of one real ticket: as a draft beside the judge, with a failed test that went back to the builder, and merged.

## Known
- The owner decided on 1 January 2027: the builders test only what they are building, and GitHub alone runs everything. This replaces the two rounds agreed a few minutes before.
- Any older text that asks the builder or the judge for a full round no longer holds: the files of the builder and the judge, the section "Tests while you build" in tickets, and the order for the judge to run the checks itself. Change the two files with this ticket. Where a ticket text still asks for a full round, the files win.
- In 2.9.0 the builder, `command` with `config.gates` in `orchestrator/lib/pipeline.mjs`, and the verifier each run `scripts/gates.sh`. `catchUp` in the same file and `checkTree` in `ship.mjs` run it again after a merge of another ticket.
- In 2.9.0 the pull request is opened after the verdict, in `openPr` in `ship.mjs`. `reconcile` already sends a failed check back with its log, but it looks only for the result FAILURE. Look at what GitHub reports for a job that was cancelled or ran out of time.
- `gh pr merge --auto` is refused when all checks are already green. GitHub answers "clean status" then. That will be the normal case once the tests start beside the judge, so merge by the same way without `--auto` in that case, and only after the two proofs were looked at.
- The workflow at GitHub runs on `pull_request`, also for a draft, and a new push stops the round before it. Turning a draft into a finished pull request does not start it again.
- The quick checks of Achentic are `sh scripts/gates.sh quick`, and of a new project the same. That word comes with a pull request of its own, because the file is protected. A project whose gate does not know it yet needs its quick command in its settings.
- At GitHub the 100 slowest of 908 tests took more than half of all test time. Several of them wait for real time to pass, up to 36 seconds. Start there: use a clock the test controls, and make the example repositories once instead of in every test.
- If `sh scripts/gates.sh quick` is not there yet when you build this, do not add it yourself. Build for it, and say so in the report.
- Achentic's own `CLAUDE.md` still tells the builder to run all tests once at the end. That file is changed by a pull request of its own, so leave it alone and name the line in the report.
- The time limit of the job at GitHub is 15 minutes since 1 January 2027.
- The code now goes to GitHub before the judge has seen it. So the quick checks and the security checks always come before the push.
- Extra high effort, because it decides which proof a merge needs.

Depends on: ACH-78
Needs from ACH-78: the files of the builder, its helpers and the judge, because what each of them runs is written there.
Not waiting for ACH-81: it is built and close to its merge, so this ticket starts beside it. It brings the records outside the branch, so that they do not start the tests again. Read its work with `git diff master...agent/ACH-81` and build so that the two fit together, but do not merge that branch, because the judge has not passed it yet. Merge master before you hand over. Should ACH-81 not be in master by then, say in the report what of done-check 8 still waits for it.

Short name: Tests at GitHub only

In one sentence: Tickets are finished sooner, because all tests run once, at GitHub, while the machine goes on building.

Change: improved

Effort: xhigh

## Tests while you build
While you build, run only the test files that cover the code you changed, and only the browser flows of the screens you changed. If a test fails only because its time ran out, run it alone first, before you look for a fault.


## Added 2027-01-01: Two tests that fail only on a busy machine

Measured on 2027-01-01 with six tickets at once, when a full round took 16 minutes. These two failed in the rounds of two tickets that had nothing to do with them, and both passed when they ran alone. One ticket lost a try, and another about 50 minutes.

- `orchestrator/test/waits.test.mjs`: "a ticket filed while a run with nothing else to build waits for the check is started before the check ends". It gives a hanging check 8 real seconds (`verdictTimeoutMs: 8000`) and expects a ticket to start before that. On the busy machine the time was over first.
- `orchestrator/test/stop.test.mjs`: "stop 2: two tickets built side by side are both saved, each with its own unfinished file". It failed on the same busy machine. Find out which time it depends on.

With the work on the slowest tests, make both independent of how fast the machine is: wait for the thing that has to happen, not for a fixed time. They must still fail when the behaviour they test is broken. Look for other tests with the same weakness, and name in the report how you searched.

## Constraints
- What works today keeps working while this is built. A project that is not touched behaves as before after the next release.
- An agent that is unsure takes the most likely meaning, says so in its report and goes on.
- Nothing on the line ever writes a GitHub issue. Issues are only read.
- No key, password or private detail in the code, a ticket, a log or a picture.
- The one place that starts an agent stays the only one, so that another AI can be added there later. Build nothing for other AIs now.
- Mission control gets a very simple new look. New pages come only with the tickets "You see and steer all work on simple pages", "Features and releases have a page for each project", "You read and change what every agent is told" and the hive. Any other ticket builds what is behind the screens and leaves the pages alone, unless its done-check names one. Example screens below then only show which data is needed.
- Every screen works on a phone, a tablet and a computer, with a finger and with a mouse. Clear before pretty.
- Do not edit gate or CI configuration, `CLAUDE.md`, `.claude/` or the scripts in `package.json`. If something there has to change, name it in the build report.
- Commit locally on the branch the orchestrator checked out. Do not push.

## What was decided

The owner decided all of this. "You" below is the owner. It says what is wanted, not how to code it. Example screens and their numbers are made up. "Today" means version 2.9.0, so look at the code first: some of it may have changed since.

### Words all tickets of the new Achentic share

These lines are fixed, so that tickets built side by side fit together. Whoever is built first adds the reading of a line it needs; a line nobody reads yet does no harm.

- A note is a file in a project's inbox. Its first lines are `Asked by:` with one of `owner`, `claude`, `agent <id>`, `issue <login>`, `grafana`, `glitchtip`, and `Seen:` with the time.
- A ticket carries `Asked by:`, `Breaking: yes`, `Hardness: normal` or `hard`, `Security: yes`, `Risk: <what and how it is handled, or none and why>`, `Feature: <name>`, `Epic: <id>`, `Rule change: yes` and `Approved: <time>`, each only when it applies, beside the lines it has today. An `Effort:` line, when there is one, still wins over `Hardness:`.
- A ticket has a section `## Brief` for the owner, a section `## Read first` with the notes and files that matter, and a section `## Checklist` with numbered lines for the builder and the judge.
- An epic is a file `tickets/epics/<id>.md` with a brief for the whole request and the list of its tickets.
- A ticket written the old way keeps working: it counts as asked by the owner, normal, not breaking and without an epic, and its done-check is its checklist.

### The decisions for this ticket

- **All tests run at GitHub only.** GitHub runs all of them when the builder is done, beside the judge. The builder runs only the tests for what it changed. The judge runs none and tries the real app. The machine never runs them all. Nothing merges while a test fails.
- **GitHub may take 15 minutes for the tests.** Before, it stopped them after 5.
- **A private project is checked before it moves over.** GitHub runs tests for free only for public projects. For private ones a free account has about 2,000 minutes a month, and a paid Pro account about 3,000. Also the lock that stops a merge with a failed test needs Pro there. Until that is settled, a private project runs all its tests once on the machine.

## Added 2027-01-01, 13:10: fewer and shorter rounds

The owner wants the open tickets to use less. Real faults still count, and nothing merges with less proof.

- **Builder:** keep one section "Since the last verdict" in the build report: the commit that was judged, each finding in one line and what you did about it. Replace it each round.
- **Judge, when the ticket was judged before:** start with that section. Check each finding, then read what changed since the judged commit (`git diff <commit>..HEAD`) and try to break that and what it touches. The rest of the ticket was judged already, so do not start over there. Fill in the whole checklist all the same, from the earlier proof where nothing changed.
- **Judge, always:** when you find a fault, finish looking before you answer, and name every fault you know in one verdict. Style, wording and small repetitions are notes.

## Added 2027-01-01: which tests run on the machine

The owner decided that all tests run at GitHub, before anything merges. This replaces every line in this ticket, in `CLAUDE.md` and in your instructions that asks for a full round on the machine. A full round here slows every other ticket down, and its timing tests fail for no reason while the machine is busy. Nothing merges without it: GitHub runs every test on the exact code first.

- **Builder:** run `sh scripts/gates.sh quick` and only the test files that cover what you changed. Do not run them all, also not at the end.
- **Both:** always run `node --test orchestrator/test/private-names.test.mjs` as well. It reads every file, takes a few seconds and is not part of the quick checks.
- **Judge:** where your instructions say `sh scripts/gates.sh`, run `sh scripts/gates.sh quick`, then only the test files that cover the change. Use the time for the running app and for trying to break the change. A full round that was not run on the machine is not a fault of the ticket.

## Notes from your review (2027-01-01 12:18)
From the agent watching this run, not from the owner. Fix the two findings of the last verdict, each with a test that fails without the fix.

Four judges in a row found a combination nobody had thought of. So before you hand over, write one table in the design note: on one side what the judge does (works, slow, pauses at the limit, is stopped, said yes, said no, the owner's yes is awaited), on the other side what happens at GitHub (tests running, green, red, out of time, never started, in conflict with main, GitHub not reachable, closed but not open again, a new commit arrives). For each pair write what Achentic does in a few words, and check it against the code. Where a pair has no test and could block a ticket, merge it without proof or start the tests twice, add one.

Facts from the real GitHub: a running check has `status: IN_PROGRESS`, `conclusion: ""` and `completedAt: 0001-01-01T00:00:00Z`. The log is in the TAP form (`ok 2 - name`, then `duration_ms:` on a later line). A full round takes 4 to 5 minutes.

ACH-85 merges in the next minutes and clashes with this branch in `decisions.mjs`, `pipeline.mjs` and `ship.mjs`. Merge master as the last step, run the quick checks, the tests of what you changed and the private-names test, and hand over.
