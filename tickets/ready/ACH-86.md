# An agent tests only what it changed while it builds

## Goal
A ticket is finished sooner, because the agent that builds it runs all tests once at the end and not after every step.

## Done-check (must be able to pass or fail)
1. The builder's own file says it in plain words: while building, run only the tests and browser flows of what you changed; run everything once when the change is finished; if something fails then, fix it and run only what failed again. A test with the fake Claude finds this in what the builder is given on the first try, on a try after a rejection, and after a stop.
2. The helper that writes code is told the same, and that it never runs all tests itself.
3. The builder is told that several tickets are built at once on the same machine, and that a test that only ran out of time is run alone before anybody looks for a fault.
4. Nothing is checked less before a merge. The branch check, the gates, the project's check, the judge and the checks after another ticket's merge run the same commands as before. The tests that cover them are unchanged and pass.
5. The ticket template and the project template say nothing else about when to test. The builder's file is the one place for this rule, and the other pages do not repeat it.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- For every line above, the test that fails without the change, or output that shows it.
- In the build report: how many full rounds of tests this ticket's own builder ran, and how long each took.

## Known
- Measured on 2027-01-01 with six tickets at once: each builder had started two to five full rounds within 70 minutes. A round takes 5 to 8 minutes with one to three tickets at once, and 12 to 15 minutes with six.
- The line in Achentic's `CLAUDE.md` that the tests must pass before a commit is changed by a pull request of its own, so leave that file alone.
- While you build this ticket, work by the same rule: only the tests of what you changed, and everything once at the end.

Depends on: ACH-78
Needs from ACH-78: the builder's own file with its instructions and its helpers, because this rule is written there.

Short name: Fewer test rounds

In one sentence: Tickets are finished sooner, because agents no longer run all tests after every step.

Change: improved

## Constraints
- Do not edit gate or CI configuration, `CLAUDE.md`, `.claude/` or the scripts in `package.json`. If something there has to change, name it in the build report.
- Commit locally on the branch the orchestrator checked out. Do not push.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-86`. Do not push.
