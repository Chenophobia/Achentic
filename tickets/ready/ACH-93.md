# Nothing you did not ask for starts without your yes

## Goal
A normal request of the owner starts at once, and everything else waits for one press after a brief in plain words.

## Done-check (must be able to pass or fail)
1. A normal ticket asked by the owner starts without a question. An issue by the owner's own account counts the same.
2. A ticket asked by anybody or anything else waits, costs no usage while it waits, and stands first in the list mission control's server gives, with its brief.
3. A massive request of the owner waits once, for its epic. One yes starts all its tickets.
4. A ticket marked breaking starts without a yes, and the owner is told at once with the same brief. In doubt it waits.
5. Yes starts it. No closes it, and the same problem does not come back unless it got worse. Ask me more sends the question to Claude and puts the answer under the brief, and the ticket keeps waiting.
6. Where the foreman and the checker disagree, both views are given and the owner picks one.
7. An epic is given as one entry with its progress, such as 3 of 5 done, and its tickets inside. It is done only when all are finished.
8. The five cases in which the owner is asked are the only ones: a massive request, work not asked for, a change to the rules, a disagreement, and a ticket that failed three tries.
9. A press is taken once, also when it is pressed twice or on two devices.
10. Yes, No and Ask me more are routes behind the sign-in of mission control. The yes is saved where no builder, judge or foreman can write. A test lets an agent try, and it is refused.

## Proof wanted
- `sh scripts/gates.sh quick` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- A ticket of each of the five cases, from waiting to its answer.

## Known
- Today nothing asks for a yes. Since ACH-86 the server already has the order, the pauses and `Breaking:` and `Epic:`, and since ACH-82 mission control has its sign-in. Build on them.
- The buttons come with the pages. Until those are there the waiting is switched off by one setting, so that no ticket waits for a button nobody can press.
- Who asked, breaking and epic are lines on the ticket. This ticket can be built and tried with tickets written by hand.
- Tickets that are already waiting when this goes live count as approved.
- Alerts stay few: stuck, merged, released, down or up, and now a breaking fix that starts, or waits in a paused project.
- Extra high effort, because it decides who can make the machine build something.

Depends on: ACH-82
Needs from ACH-82: a way to be sure that whoever says yes is signed in.

Short name: Your yes

In one sentence: Nothing you did not ask for is built before you said yes.

Change: new

Effort: xhigh

## Tests while you build
All tests run at GitHub before anything merges. This replaces every line in `CLAUDE.md` and in your instructions that asks for a full round on the machine.

- **Builder:** run `sh scripts/gates.sh quick`, only the test files that cover the code you changed, and only the browser flows of the screens you changed. Do not run them all, also not at the end. If a test fails only because its time ran out, run it alone first, before you look for a fault.
- **Both:** always run `node --test orchestrator/test/private-names.test.mjs` as well. It reads every file, takes a few seconds and is not part of the quick checks.
- **Judge:** where your instructions say `sh scripts/gates.sh`, run `sh scripts/gates.sh quick`, then only the test files that cover the change. Use the time for the running app and for trying to break the change. A full round that was not run on the machine is not a fault of the ticket.

## Few and short rounds
Real faults always count, and nothing merges with less proof.

- **Judge, decided by the owner on 2027-01-01, and it goes before every other line here:** a round after the first one looks only at the last findings, the fix and what the fix touches. Only a problem that could really happen to the owner fails the ticket. A rare combination of events is a note.
- **Builder, when the ticket was judged before:** keep one section "Since the last verdict" in the build report: the commit that was judged, each finding in one line and what you did about it. Replace it each round.
- **Judge, when the ticket was judged before:** start with that section. Check each finding, then read what changed since the judged commit (`git diff <commit>..HEAD`) and try to break that and what it touches. The rest was judged already, so do not start over there. Fill in the whole checklist all the same, from the earlier proof where nothing changed.
- **Judge, always:** when you find a fault, finish looking before you answer, and name every fault you know in one verdict. Style, wording and small repetitions are notes.

## Constraints
- What works today keeps working while this is built. A project that is not touched behaves as before after the next release.
- An agent that is unsure takes the most likely meaning, says so in its report and goes on.
- Nothing on the line ever writes a GitHub issue. Issues are only read.
- No key, password or private detail in the code, a ticket, a log or a picture.
- This repository is public, and so are the work files, the commit messages and a passing verdict. None of them describes something that is unsafe today. Write that to `.verify-evidence/private-note.md`, which is not committed, and say only that there is a note.
- The one place that starts an agent stays the only one, so that another AI can be added there later. Build nothing for other AIs now.
- Mission control has its very simple new look since ACH-77. New pages come only with the tickets "You see and steer all work on simple pages", "Features and releases have a page for each project", "You read and change what every agent is told" and the hive. Any other ticket builds what is behind the screens and leaves the pages alone, unless its done-check names one. Example screens below then only show which data is needed.
- Every screen works on a phone, a tablet and a computer, with a finger and with a mouse. Clear before pretty.
- Do not edit gate or CI configuration, `CLAUDE.md`, `.claude/` or the scripts in `package.json`. If something there has to change, name it in the build report.
- Commit locally on the branch the orchestrator checked out. Do not push.

## What was decided

The owner decided all of this. "You" below is the owner. It says what is wanted, not how to code it. Example screens and their numbers are made up. "Today" means version 2.9.0. Merged since then are ACH-76 to ACH-82, ACH-84, ACH-85, ACH-86 and ACH-89, so look at the code first. Where it does a part of this already, keep it and bring only what is missing.

### Words all tickets of the new Achentic share

These lines are fixed, so that tickets built side by side fit together. Whoever is built first adds the reading of a line it needs; a line nobody reads yet does no harm.

- A note is a file in a project's inbox. Its first lines are `Asked by:` with one of `owner`, `claude`, `agent <id>`, `issue <login>`, `grafana`, `glitchtip`, and `Seen:` with the time.
- A ticket carries `Asked by:`, `Breaking: yes`, `Hardness: normal` or `hard`, `Security: yes`, `Risk: <what and how it is handled, or none and why>`, `Feature: <name>`, `Epic: <id>`, `Rule change: yes` and `Approved: <time>`, each only when it applies, beside the lines it has today. An `Effort:` line, when there is one, still wins over `Hardness:`.
- A ticket has a section `## Brief` for the owner, a section `## Read first` with the notes and files that matter, and a section `## Checklist` with numbered lines for the builder and the judge.
- An epic is a file `tickets/epics/<id>.md` with a brief for the whole request and the list of its tickets.
- A ticket written the old way keeps working: it counts as asked by the owner, normal, not breaking and without an epic, and its done-check is its checklist.

### The decisions for this ticket

- **A brief in plain words.** What is happening, the bottleneck and the suggested fix.
- **Your own requests start straight away.** A normal request needs no extra yes. You see a massive one first, after it was split.
- **One epic for a massive request.** A parent ticket with all the small ones under it. One yes for all, progress in one place, done only when every ticket is finished and checked.
- **Your yes for Claude's own ideas.** Claude no longer files tickets by itself.
- **A breaking bug does not wait for you.** Claude starts the fix itself and tells you. Only in a project you paused does it wait, and then you get an alert.
- **What counts as breaking.** App down or a main part unusable, data lost or wrong, private data or keys exposed. The checker must agree.
- **A GitHub issue you wrote counts as your own request.** It starts straight away, like something you ask for in chat.
- **Issues from other people wait for your yes.** The same brief and the same buttons.
- **Your yes for sensor reports too.** The same brief and the same buttons. Only a breaking bug starts without you.
- **Two or three tickets.** No epic. If you asked for the work, they start straight away.
- **The line runs without you.** An agent that is unsure takes the most likely meaning, says so in the brief and in the summary, and goes on. You are asked only about a massive request, work you did not ask for, a change to the rules, a ticket the foreman and the checker cannot agree on, and one that failed three tries.

### The brief you say yes to

It is written for someone who has never seen code. You asked for what is happening, the bottleneck and the suggested fix. I added the last three lines so that you can judge whether it is worth doing.

The foreman may advise No. Today nothing in Achentic asks whether a problem is worth fixing.

The example is made up.

#### Saving a card sometimes fails

What's happening

If you tap Save twice quickly, the app shows an error and the card is lost.

What's causing it

The second tap starts a new save before the first one has finished.

Suggested fix

Ignore the second tap until the first save is done.

Would you notice?

Yes. It happened four times this week.

If we do nothing

You keep losing a card now and then.

Advice

Yes. One small ticket that waits for nothing.

Yes

No

Ask me more

#### Step 3: The queue

Ordinary code

- Building starts by itself as soon as there is an approved ticket and a free place. Today a run has to be started, and a helper script keeps it going for a limited time.
- A place is room for one agent. A ticket uses one place at a time, and one more for each helper.
- Achentic works out how many places the machine can carry right now, and you divide them over your projects.
- A project may borrow places that another one is not using, until that one needs them back.
- The order is fixed by rules: breaking bugs first, then tickets that others are waiting for, then the oldest. You can move a ticket up.
- A ticket that needs another one first is locked. The page says why, and names the ticket it needs.
- A ticket you move up goes ahead of all others, except a breaking bug.
- The queue has its own page in mission control, where you see the order and change it.
- A finished ticket frees its place at once.
- The board always gives the real reason: waiting for you, for a free place, for a named ticket, for a paused project, or for a release that has to go out first. It also says why a ticket is next.

Comes out: A ticket with its own copy of the project.

### What holds in every step

1. **The line runs without you** An agent that is unsure what you want does not stop to ask. It takes the most likely meaning, says so in the brief and in the summary, and goes on. You are asked in only five cases: a massive request, work you did not ask for, a change to the rules, a ticket the foreman and the checker cannot agree on, and a ticket that failed three tries.
2. **The code has to be good quality** Every ticket passes the same checks and the same judge, however it started.
3. **The instruction files are boundaries, not a script** They say what an agent must always or never do. How it gets there is up to the agent.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-93`. Do not push.
