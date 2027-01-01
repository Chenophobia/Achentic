# Every project explains itself in the same way

## Goal
Every project has a README for people, a note per feature for agents, and one instruction file that any AI can read.

## Done-check (must be able to pass or fail)
1. A new project has AGENTS.md with only what is special about that app, and a CLAUDE.md with the one line that points to it. Claude started there knows the rules, shown by asking it.
2. The rules that hold for every project stand once, in Achentic's own agent files, and are no longer copied into each project.
3. AGENTS.md is protected like CLAUDE.md: a ticket that touches it is stopped.
4. A new project has only README, AGENTS.md and CLAUDE.md beside its code, and its notes in the notes folder. The page check accepts it without a line added by hand.
5. The map of a project has at most 100 lines and says which feature is where. Every feature has one note of at most 60 lines in the notes folder of its project, with what the code cannot show quickly: what it does, why it works that way, its files, and links to the features it is connected to. The page check refuses a note without these parts, with a link to a note that does not exist, or with a file that is gone.
6. The README holds the how-tos. There is no separate list of changes and no list of pages. What is new comes from the release list.
7. A ticket that changes nothing that matters changes no page. Two test tickets show it: a new colour gives no change, a new feature gives a new note and a how-to in the README.
8. Every agent finds the notes: AGENTS.md says which setting names the folder, and each agent gets the map, then the notes and files under "Read first" in its ticket. A ticket without that list gets the notes of the feature it names. A test with the fake Claude reads what each agent was given. In the sandbox the notes folder can be written by the docs writer only and read by all others: a test lets a builder try to write there, and it fails.
9. New notes are a draft that belongs to the ticket, kept in the notes folder. They count from the moment its code is merged, and go when the ticket is cancelled. Two tickets that change the same note keep both changes. If they changed the same sentence, the docs writer writes it again from the newest note.
10. GitHub cannot see the notes, so the page check there looks only at the README and AGENTS.md. The notes are checked on the machine before the merge. The tests use a stand-in folder.
11. The docs writer changes only guide pages. It corrects or deletes before it adds, and writes only what it saw in the code or tried.
12. When AGENTS.md is out of date the docs writer leaves a note for the foreman instead of changing it.
13. The page check says when AGENTS.md or the page with the big picture is longer than 200 lines.
14. A command moves an existing project to this shape and shows every change first: what is still true in `docs` goes into the notes, and the folder goes. It is tried on the example app.
15. Achentic's own guide pages follow the same shape, as far as a ticket may change them. Its README and the setup guide stay in the repository.
16. Achentic itself is the first project in the notes folder: one note per feature, the big picture, how to run it, its settings and its decision log. The notes are written from the code, not copied from old pages, and each statement is checked against the code. The other projects stay as they are and keep working.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- The pages of a new project, and the example app before and after.

## Known
- The page check, the shape of each page and the docs writer exist already.
- Achentic's own CLAUDE.md is changed by a pull request of its own, so leave it alone.
- While this ticket is built, the setting for the notes folder is still empty and the builder's sandbox cannot write to the real folder. So a command writes the first notes of a project from its code. Lines 14 to 16 are shown on Achentic itself with that command and a stand-in folder. After the release the owner's side runs the same command on the real folder.
- The version that builds this ticket still writes its decision log into the repository at every merge. So Achentic's own old pages and its decision log are not deleted in this ticket's change. The command moves them after the release.

Depends on: ACH-81
Needs from ACH-81: the notes folder with its setting, the safe way to read and write there, and what happens when it cannot be read.

Short name: The same pages everywhere

In one sentence: Every project has a README for you and short notes for the agents.

Change: improved


## Added 2027-01-01: Test only what you changed while you build

The owner decided this on 2027-01-01, after agents had run all tests up to five times for one ticket.

- While you build, run only the test files that cover the code you changed, and only the browser flows of the screens you changed.
- Run everything once, when the change is finished and before the last commit: `sh scripts/gates.sh`, and the full browser check if the ticket changes a screen. The line in `CLAUDE.md` that the tests must pass before a commit means this last commit.
- If something fails in that full round, fix it and run only what failed again. The orchestrator runs everything again after you, and that stays as it is.
- Several tickets are built at once on the same machine. If a test fails only because its time ran out, run it alone first, before you look for a fault.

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

- **One instruction file per project, AGENTS.md.** Every AI can read it. CLAUDE.md becomes one line that points to it. Only you approve a change.
- **The same pages in every project.** A README for you, and notes for the agents, one per feature. The structure under How a project explains itself.
- **The README and AGENTS.md stay with the code.** AGENTS.md sends every agent to the notes on that disk. The place of the folder is a setting.
- **Fewer pages.** How-tos go into the README, reasons into the feature notes, and what is new comes from the release list.
- **New notes count at the merge.** Until then they are a draft that belongs to the ticket. Two tickets that change the same note do not overwrite each other.
- **Achentic moves to that disk first.** With everything of its own, in the first stage. After that your other projects move into the same workflow, one by one.
- **Agents read at most 30 percent of the code.** The notes tell them where to look. 100 percent is all the code of the project.
- **The foreman makes the reading list.** It writes into each ticket which notes and files matter. The other agents start from there.

### What the docs writer writes

Two things: **one page for you**, the README, and **short notes for the agents**, one for each feature. It writes no code and no report about the ticket. The examples are for a ticket that adds an Export button.

| Page | For whom | What stands in it | Example |
|---|---|---|---|
| README.md | You | What the app is, how to install and start it, and how to do the common things, step by step | "Export your cards: open the settings, press Export, choose the cards, press Save" |
| features/ | Agents | One note per feature: what it does, why it works that way, which files it is made of, and links to the features it is connected to | A new note "Export my cards", with links to "Review cards" and "Card audio" |
| architecture.md | Agents | The big picture: the parts, how they fit together, and where code belongs | Exporting is a new part. The page says where its code stands |
| runbook.md | Agents, and you if something breaks | How to run it, put it live, go back, and fix known problems | An export fails when the disk is full. The page says how to see that and what to do |
| reference/ | Agents | Facts to look up, such as every setting | A new setting for the largest file, with its normal value |

What is new in a version is not on this list. It comes from the release list, so nobody writes it twice.

#### When it writes nothing

If a ticket changes nothing that matters, the docs writer does nothing. A change matters when at least one of these is true:

- You use the app in a different way than before.
- A feature is new, is gone, or is connected to another feature than before.
- A page now says something that is not true.

So a new colour or a small repair changes no page.

#### Where the pages live

The notes live only on a disk you chose, and no copy of them stays on the disk of the machine. Every agent looks them up there. Mission control shows them as the hive. Only the README stays with the code, because people read it there.

#### How it goes

1. **The judge settles the code first.** Until then the docs writer does not start, so it never writes about code that is still changing.
2. **The docs writer writes.** It gets the change and what the judge saw in the running app.
3. **Ordinary code looks first.** Only the README and the notes may have changed, and the links and commands in them must work.
4. **The judge looks a second time**, only at the pages. It is the same judge, so it still knows what it saw.
5. **A wrong page goes back to the docs writer**, never to the builder.
6. **If its second try is wrong too,** the ticket merges without the new text, and a note goes to step 0. The code is fine, so it does not have to wait.

Then the code and the README are merged, and in the same moment the new notes count. Until then they are a draft that belongs to the ticket, so the notes always describe the merged code.

If two tickets changed the same note, both changes are kept. If they changed the same sentence, the docs writer writes it once more, with the newest note in front of it.

### The notes folder

One folder, with one folder in it for each project. All of it is plain text with links, so you can also open it in Obsidian, a free program that draws notes as a graph.

#### On that disk

````text
Achentic/
  mistakes.md
  first-app/
    features/
    architecture.md
    runbook.md
    reference/
    decisions.md
    releases/
    tickets/
  second-app/
  achentic/
````

#### With the code

````text
first-app/
  README.md
  AGENTS.md
  CLAUDE.md
  src/
  test/
````

AGENTS.md tells the agents to look in the notes. Where the folder is stands in a setting on the machine, because one of your repositories is public.

#### Who looks up what

Every agent reads the notes on that disk before it starts. It reads only the ones that matter for its ticket.

| Agent | What it looks up |
|---|---|
| Foreman | The features and how they connect, earlier decisions, and what was asked before |
| Architect | The big picture and earlier big decisions, so it does not decide the same thing twice |
| Checker | The features that the ticket touches, to find what the foreman forgot |
| Builder | The notes of the features it changes, and how the parts fit together |
| Judge | The notes of the features next to the change, because those could break |
| Docs writer | The notes it has to correct. It is the only agent that may write there |

#### If that disk is not connected

Agents would then work without knowing the project, so Achentic waits.

- You get an alert at once, and mission control shows it.
- No new ticket starts. A ticket that is being built goes on, and waits before the docs writer.
- No release starts. Your live apps do not need that disk, so they keep running.
- Only a breaking bug is still fixed. Its notes are written when that disk is back.
- When that disk is back, everything goes on by itself.

#### If that disk breaks

The notes have no second copy at first. A private backup comes later. Until then your code, the README and your live apps are safe, because they are not on that disk. The notes could be written again from the code. Old decisions and ticket descriptions would be lost.

Keys never go into the notes. Ordinary code checks that before anything is saved.

#### Achentic first, then your other projects

1. **Achentic is set up on that disk first,** with everything of its own: its notes, written from its code, its decisions and its records. This is part of the first stage of the build.
2. **The whole new workflow is built** and tried on Achentic itself.
3. **Then your other projects move,** one by one, into the same workflow and onto that disk. The first app goes first, because it is live and smaller. The second app follows once it is live.

A project that has not moved yet keeps working as it does today.

#### What moves

- The docs folder of each project goes. What is still true in it moves into the notes, and the rest is deleted.
- The decision log, today docs/ADR.md in each project, moves too.
- Two pages stay in the Achentic repository: its README and the setup guide. You need those before the notes exist, for example on a new computer.
- Whoever works on the code without that disk, such as Claude in the cloud, sees only the README and AGENTS.md.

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

### How a project explains itself

Every project has the same pages in the same places, on that disk or with the code, so you and the agents always know where to look. Most of this exists today. README for you, a note per feature for the agents, and one instruction file that only you can approve changes to.

#### The folders

````text
my-app/
  README.md
  AGENTS.md
  CLAUDE.md
  src/
  test/
  tickets/
````

#### What AGENTS.md looks like

````text
# Flashcards

## What this app is
Flashcards for learning a language. It is live and
used every day, so never lose anyone's progress.

## Commands
Install:  npm ci
Start:    npm start
Checks:   npm run gates
Try it:   node tools/verify/drive.mjs all

## Where things are
src/server   the server and the database
src/client   the screens
src/shared   logic that both use
More: the notes of this project, on the disk named
in the setting ACHENTIC_NOTES. Read the big picture
and the features you are about to change.

## Rules only this app has
- The database layout may not change.
- Every screen works on a phone, tablet and computer.

## Code rules
Enforced by the checks. The list is in the notes.

## Never
- Push, release or delete data.
- Change the checks or this file.
- Write a key or a password anywhere.

## Done means
The checks pass, the ticket's own check passes on the
running app, and the report says what was not tested.
````

#### Who may change which page

| Page | What it is for | Who reads it | Who may change it |
|---|---|---|---|
| README.md | What the app is, how to start it, and how to do the common things | You | Docs writer |
| AGENTS.md | The instructions every agent reads before it starts | Agents | Only with your yes |
| CLAUDE.md | One line that sends Claude to AGENTS.md | Claude | Only with your yes |
| On that disk: features/ | One note per feature, with links to connected features | Agents, and you in the hive | Docs writer. A reason that the code cannot show comes from the builder's report |
| On that disk: architecture.md | The big picture | Agents | Docs writer |
| On that disk: runbook.md | Run it, put it live, go back, fix known problems | Agents, and you if something breaks | Docs writer |
| On that disk: reference/ | Facts to look up, such as all settings | Agents | Docs writer |
| On that disk: decisions.md | The decision log: one entry for every merged ticket | You and agents | Ordinary code, at the merge |

#### Why AGENTS.md

AGENTS.md is an open standard that many AI tools read, so the same file works if you use another AI later. Today our instructions are in CLAUDE.md. Claude reads AGENTS.md too, but not if there is also a CLAUDE.md, unless that file points to it. That is why CLAUDE.md stays as one line: @AGENTS.md. This also works with older versions of the Claude program.

It should stay short. Claude's guide says under 200 lines, because agents follow a long file less well.

#### What the docs writer may do

- It changes guide pages only, and only when a ticket changes something that matters.
- It first corrects or deletes an old sentence, and only then adds a new one.
- It writes something down only if it has seen it in the code or tried it.
- It may not change AGENTS.md or CLAUDE.md. A wrong line there would mislead every agent after it. If something there is out of date, it leaves a note, and you decide.
- If it sees that the code itself is wrong, it does not touch it. It drops a note at step 0.

#### What would change from today

- The instructions move from CLAUDE.md to AGENTS.md.
- Your general rules are copied into every project today. They would stand once, in Achentic's own agent files, and AGENTS.md keeps only what is special about that app.
- AGENTS.md joins the protected files, as CLAUDE.md is today.
- The notes and the decision log move to that disk.
- The docs writer moves behind the judge. Today it writes before the judge, and again after every no.
- The how-tos move into the README, and the reasons into the feature notes. The separate list of changes and the list of pages go.
- The page check looks at the README and AGENTS.md on GitHub. The same check looks at the notes on the machine, because GitHub cannot see them.

#### What good guides say about code folders

| Advice | Do we do it? | Source |
|---|---|---|
| Keep files that change together close together | Mostly. The first app is sorted by kind: screens, building blocks, sound. I would leave it. My choice: a new, larger feature gets its own folder | React |
| Do not go deeper than three or four folders | Yes | React |
| Code points one way: shared parts know nothing about the screens or the server | Yes. It becomes a hard rule that Biome checks | Bulletproof React |
| Take code straight from its file, not through a collecting file | Yes | Bulletproof React |

React's own advice is not to spend long on this. So I plan no big move of files.

#### What good guides say about documentation

| Advice | Do we do it? | Source |
|---|---|---|
| Keep four kinds of pages apart: lessons, tasks, facts and reasons | Yes, except lessons. You do not need those for your own apps | Diátaxis |
| A few correct pages are better than many old ones | Yes. The docs writer deletes before it adds | Google |
| Change the guide together with the code | Yes. The docs writer works on every ticket before it is merged | Google |
| Keep the big-picture page short, and say in it where things are and what must never happen | Yes. It may have 200 lines at most | Alex Kladov |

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

## Notes from your review (2027-01-01 11:14)
From the agent watching this run, not from the owner. Merge master first. It brings ACH-79 and a section at the end of this ticket that says which tests run on the machine. Then fix the findings of the last verdict.

Three judges in a row found faults in what happens when a ticket stops between the judge's yes and the finished pages: a pause, a limit, a block, a retry. So go through all of these exits in `writePages` and in the rewrite after a clash together, not only through the ones named. Write down for each exit what is kept, what is taken back and who goes on, and give each one a test. If one simple rule can replace the markers, take it. Run the quick checks, the tests of what you changed and the private-names test, and hand over.
