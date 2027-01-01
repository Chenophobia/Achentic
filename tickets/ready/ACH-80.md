# Every ticket tells you who decided what, and why

## Goal
On every ticket you can read, in plain words and in order, which agent worked, how hard it thought, what it decided and why.

## Done-check (must be able to pass or fail)
1. Every start of an agent adds a line with the agent, model, effort, time and usage. Code writes these from what Claude reports, so an agent cannot get them wrong.
2. Every agent leaves one or two sentences with what was decided, why, the proof and the result. An answer without them is asked for once more, and then the line says that it is missing.
3. A switch to another agent, a no with its reason, a pause and a merge each add a line.
4. One line says how much code was removed and added, counted by code from the change that merged.
5. Mission control's server gives the log of a ticket while the work is going on, newest line included.
6. Each line of an agent says how much it read: the share of the project's code, and beside it the lines of notes. Code counts both from the agent's own session record, helpers included. A test with a made-up record gives the exact numbers.
7. All lines of code in the project are 100 percent, tests included, without installed packages, lock files and generated files. A line read twice counts once. What a search or a command printed counts too. Where a record does not say which lines were read, the whole file counts. The count is an estimate. It is exact enough when at most one in ten recognisable code lines in this machine's real session records is missed. The judge measures that by comparing what the last 50 sessions displayed with what the counter counted. The README calls the number an estimate and names the kinds of commands that are not counted. Another spelling that is missed is a note, not a fault. (Limit added on 1 January 2027, because commands can be written in endless ways.)
8. Code works out the share for each project over its last ten tickets, and `status` warns above 30 percent. The number is a setting. Tickets that change the whole code are left out, with the reason shown.
9. The numbers of the present agents are measured before anything else changes, and stand in the report as the comparison.
10. The log stays complete after a retry and after a restart of the run.
11. Tickets from before this change show what is known about them and no error.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- The whole log of one real ticket.

## Known
- Today the model, the time and the cost of each run are recorded. The effort is not.
- The log is kept until the version with the ticket is live. The ticket about the disk does that part.

Short name: A log on every ticket

In one sentence: You can read on every ticket who decided what, and why.

Change: new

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

- **Every ticket has a log in plain words.** Each step shows the agent, model, effort, decision and reason.
- **The log shows what was removed and what was added.** One line in the ticket log.
- **The ticket log follows Poteto's show-me-your-work.** One line per decision: what, why, proof and result.
- **Agents read at most 30 percent of the code.** The notes tell them where to look. 100 percent is all the code of the project.
- **The reading is measured.** Ordinary code counts it for every ticket and warns above 30 percent. An agent may read more for a correct result, and says why.

### The log on every ticket

Every ticket shows who worked on it, with which model and effort, what they decided and why, in plain words. A new line appears each time an agent starts, switches, decides or sends work back.

Each decision is one line with four things: **what** was decided, **why**, the **proof** and the **result**. One more line shows what code was removed and what was added, for example "removed 120 lines, added 45". This follows Poteto's skill show-me-your-work.

| Who | Model and effort | What was decided | Why |
|---|---|---|---|
| Foreman | Opus 5.6, medium | One ticket. Called the architect. A second copy of the login check can go | You asked for a second login step. It is one result, but it touches logins, so it is security work |
| Architect | Opus 5.6, extra high | Codes from an app on your phone, not text messages. No arena | Safer and free. The choice was clear, so the arena was not needed |
| Checker | Opus 5.6, medium | Agreed. The ticket waits for nothing | No other ticket touches the login |
| Builder | Sonnet 5.6, extra high | Removed the second copy of the login check, then built the new step | The copy was on the foreman's list. The foreman raised the effort because this is security work |
| Checks | Ordinary code | Sent back | One test failed: an old code still worked |
| Builder, second try | Sonnet 5.6, extra high | Old codes are now refused | It fixed the reason the check gave |
| Judge | Opus 5.6, extra high | Passed | Tried wrong, old and reused codes. All were refused |
| Merge | Ordinary code | Merged. Waits for your release | It is not a breaking fix, so you decide when it goes live |

The model, effort, time and usage are written down by ordinary code, so an agent cannot get them wrong. So are the numbers for removed and added code. The agent only writes the decision, the reason, the proof and the result, in one or two sentences.

The log stays until the version with the ticket is live. Then it is deleted, and only the description of the ticket stays.

Today Achentic records the model, the time and the cost of each run, but not the effort. The only plain words are up to three short lines from the judge at the end.

The example is made up.

### Agents read at most 30 percent

If reading all the code of a project is 100 percent, an agent should need 30 percent or less, because the notes tell it where to look. That saves usage and time.

#### How an agent finds its way

1. **The map.** One page per project that says which feature is where. It is the page architecture.md.
2. **The right notes.** Only those of the features the ticket is about. Each note names its files.
3. **The right files.** Only those that the notes name, and the parts of them that matter.

**The foreman does this search once.** It writes a list called "Read first" into the ticket, with the notes and files that matter. The architect, checker, builder and judge start from that list and do not search again.

#### What keeps it honest

- **Notes stay short:** the map at most 100 lines, a feature note at most 60. They say what the code cannot show quickly, and never retell the code.
- **Notes stay true:** ordinary code checks that every file a note names exists.
- **Quality comes first:** an agent may always read more when it needs that for a correct result. It then says why in the ticket log. The judge still tests the real app.
- **Searching the whole code** for what can go is done by ordinary code, which finds unused and copied code without any AI. The foreman opens only the places on that list and in the notes.

#### How it is measured

| What | How it is counted |
|---|---|
| 100 percent | All lines of code in the project that people or agents wrote, tests included. Installed packages and files made by a program do not count |
| What an agent read | The different lines of code that it opened, from its own log, with its helpers. A line it reads twice counts once |
| The notes | Counted too, on a line of their own. Otherwise long notes could hide the reading |
| One ticket | Each agent has its own number. The ticket shows the highest one |

Ordinary code does the counting. The ticket shows it, and mission control warns you when a project stays above 30 percent over its last ten tickets.

**30 percent is a target, not a promise.** Nobody has measured yet how much the agents read today. So the counting is built first, and then you can compare before and after. In a very small project the share can be higher, because a few files are already a lot of it.

Two jobs do not count, because they have to read everything: writing the first notes of a project, and a ticket that changes the whole code.

Not waiting for ACH-81: The log of a ticket stays on the machine until its version is live and is never kept in the new records folder, and everything it is made from (the list of agent runs, the agents' own session records and the merged change) is already there today, while the lines of notes can be counted from the project's present documents and a made-up test record.

## Added 2027-01-01: which tests run on the machine

The owner decided that all tests run at GitHub, before anything merges. This replaces every line in this ticket, in `CLAUDE.md` and in your instructions that asks for a full round on the machine. A full round here slows every other ticket down, and its timing tests fail for no reason while the machine is busy. Nothing merges without it: GitHub runs every test on the exact code first.

- **Builder:** run `sh scripts/gates.sh quick` and only the test files that cover what you changed. Do not run them all, also not at the end.
- **Both:** always run `node --test orchestrator/test/private-names.test.mjs` as well. It reads every file, takes a few seconds and is not part of the quick checks.
- **Judge:** where your instructions say `sh scripts/gates.sh`, run `sh scripts/gates.sh quick`, then only the test files that cover the change. Use the time for the running app and for trying to break the change. A full round that was not run on the machine is not a fault of the ticket.

## Notes from your review (2027-01-01 10:14)
From the agent watching this run, not from the owner. Only two small things are left: the made-up path in `orchestrator/test/reading.test.mjs:105` that the private-names test refuses, and the old numbers in `docs/05-unverified.md` and the build report. Fix them, merge master, run the quick checks, the tests of the change and `node --test orchestrator/test/private-names.test.mjs`, and hand over.
