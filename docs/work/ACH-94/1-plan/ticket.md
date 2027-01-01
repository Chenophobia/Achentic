# You see every feature of a project and where it stands

## Goal
Every project has a list of all its features and where each one stands, and nobody keeps it by hand.

## Done-check (must be able to pass or fail)
1. Mission control's server gives one line per feature, with its tickets: planned, being built, on the test copy, or live since a version.
2. Code works the state out from the tickets that name the feature, from merges and from releases. A test moves one feature through all four states.
3. Several tickets with one feature give one line. A fix belongs to the feature it repairs and makes no new line.
4. A removed feature leaves the list, and the decision log says when and why.
5. A command lets Claude write the first list of a project from its code, guide pages and old tickets. It is a draft until the owner accepts it. The owner can correct it first.
6. The list is kept on the machine, outside the repositories, and is given to whoever writes tickets.
7. A ticket without a feature still stands in the list, under "no feature named".

## Proof wanted
- `sh scripts/gates.sh quick` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- The draft of the first list of one example project.

## Known
- Today mission control only knows tickets.
- The first list of a real project is made after the release. This ticket brings the way to make it.

Short name: The feature matrix

In one sentence: You see what each project can do and what is on its way.

Change: new

## Tests while you build
All tests run at GitHub before anything merges. This replaces every line in `CLAUDE.md` and in your instructions that asks for a full round on the machine.

- **Builder:** run `sh scripts/gates.sh quick`, only the test files that cover the code you changed, and only the browser flows of the screens you changed. Do not run them all, also not at the end. If a test fails only because its time ran out, run it alone first, before you look for a fault.
- **Both:** always run `node --test orchestrator/test/private-names.test.mjs` as well. It reads every file, takes a few seconds and is not part of the quick checks.
- **Judge:** where your instructions say `sh scripts/gates.sh`, run `sh scripts/gates.sh quick`, then only the test files that cover the change. Use the time for the running app and for trying to break the change. A full round that was not run on the machine is not a fault of the ticket.

## Few and short rounds
Real faults always count, and nothing merges with less proof.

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

- **A feature matrix for every project.** One line per feature, also when it has several tickets, and where it stands: planned, being built, on the test copy or live. Every ticket says which feature it belongs to.
- **How the feature matrix is filled.** By itself, from the tickets. A fix belongs to the feature it repairs, and a removed feature leaves the list.
- **The first feature list.** Claude writes it once for each project, and you check it once.

### The feature matrix

Every project has a page in mission control with all its features and where each one stands. A feature with several tickets is still one feature, so it has one line. Open the line and you see its tickets.

#### First app

| Feature | Where it stands | Tickets |
|---|---|---|
| Review cards | Live | Was there before this list |
| Count the streak | Live since 1.4.0 | 2 of 2 finished |
| Sort cards by date | On the test copy, waits for your release | 1 of 1 finished |
| Export my cards | Being built | 3 of 5 finished |
| Remember the last deck | Planned, waits for your yes | 0 of 1 finished |

#### A feature is not the same as an epic

| What | What it is | How long it lasts |
|---|---|---|
| Feature | Something your app can do, such as "Export my cards" | As long as the app can do it |
| Epic | One massive request, cut into more than about three tickets | Until its last ticket is finished |
| Ticket | One piece of work. It always says which feature it belongs to | Until it is merged. Its description stays |

- A feature is built by one epic, or by one single ticket if it is small.
- The epic ends when it is built, and the feature stays.
- A fix that comes later belongs to the feature that is already live.

#### The first list

Claude writes the first list for each project. It reads the code, the guide pages and the old tickets. You check the list once and correct what is wrong.

#### How it is filled

- **By itself.** The foreman writes on each ticket which feature it belongs to, a new one or one that exists. Ordinary code counts the tickets and works out where the feature stands. No agent keeps the list up to date by hand.
- **Fixes and small changes** belong to the feature they touch, so they do not become features of their own.
- **A feature that is removed** leaves the list, and the decision log says when and why.

#### What it is good for

- **You** see what your app can do, and what is on its way.
- **The releases page** uses it to show one line per feature, and only features that are complete.
- **The foreman** sees whether something already exists before it writes a ticket.

The features and numbers here are made up. Today there is no such list. Mission control only knows tickets.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-94`. Do not push.
