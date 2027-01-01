# You see and steer all work on simple pages

## Goal
The owner sees at a glance what is being built, what is next and what needs a yes, and can steer all of it from a phone.

## Done-check (must be able to pass or fail)
1. Home shows two things and no more: what needs the owner, and what is being built now. What is next stands on a page of its own, Queue, with an entry in the menu. Everything else is behind a press.
2. Under what needs the owner stands only what goes no further without the owner. A ticket that passed and merges by itself is not among them: it says "Being merged" until it is in, also in the time before its pull request opens. It moves to the owner only when the merge really needs them, and then says what to do.
3. A step that ordinary code does is as visible as an agent at work: the tests, the try in the browser, the wait for GitHub and the merge. It says in plain words what runs, since when, and how far it is, such as "26 of 41". Where the number is not known it says so, and a step that has not moved for long says that too. A test takes a ticket through each of these steps and finds none where nobody seems to work on it.
4. What needs the owner shows its brief with Yes, No and Ask me more. A disagreement shows both views, and an epic is one entry with its progress and its tickets inside.
5. The queue shows all projects in one list with the real reason why each ticket waits. Move up works by one press, and a ticket that needs another one offers Move both up.
6. A new ticket shows on the queue page at once and without a reload, whichever way it came in: from the foreman, written by hand on the machine, or by a pull request. One from a pull request shows within a minute of its opening, says that it waits for the merge, and is not built before that. A test files one in each way.
7. Pause and Resume work for all projects, one, several, an epic or a single ticket, and it is always visible what is paused.
8. A ticket opens with its brief, its checklist with what the builder made and what the judge found, its log while the work goes on, and how much of the code was read.
9. Settings shows the number of agents: the total, the parts with plus and minus, "8 of 8 given out", the state of the machine with its free space, and the Claude plan: whether there is room, and when its window starts again. No percentage is shown while Claude gives none, and something that is not known says so.
10. A press is taken once, shows at once that it was taken, and says in plain words when it did not work.
11. Empty, loading, much too much and no connection each have a state of their own: no tickets, 200 tickets, and the server gone.
12. Nothing on these pages decides anything. Order, sums and permission come from the server, and a request without a sign-in is refused.
13. The setting that switched the waiting for a yes off is gone, and the waiting is on.
14. A run that stopped while tickets wait says so in one plain sentence with a Start button: which project, since when, and how many tickets wait. It shows no command and no list of states. A test with a run that ended many times in a row shows one sentence.

## Proof wanted
- `sh scripts/gates.sh quick` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- Pictures of every page on a phone, a tablet and a computer, before and after.
- One ticket steered by touch alone: moved up, paused, resumed and approved.

## Known
- Since 2.10.0 the pages Home, Queue, Projects and Settings exist in the new look. Go by what is there and bring what is missing.
- In 2.10.0 a stopped run stands under what needs the owner with a line such as "idle; idle; merging; idle" and a long command. The owner can do nothing with either.
- The server gives all of this already. If something is missing there, add it there and not in the page.
- Since ACH-66 the old board shows a new ticket at once, and one from an open pull request after about a minute, because GitHub is asked once a minute. Keep what it does on the server, and show it on the queue page. That a real pull request shows up was never tried.
- In 2.9.0 a passed ticket stands under "Needs you" as "ready to merge" until its pull request opens, and a step without an agent shows nobody at work. The owner took the first for a question that had to be answered.
- The example screens below show what stands on a page. How it looks comes from the design the owner picked, and where the two differ, the design wins.

Depends on: ACH-77, ACH-86, ACH-93, ACH-80, ACH-79, ACH-76
Needs from ACH-77: the design the owner approved, with its menu and the parts all pages are made of. No page is built in the old look first.
Needs from ACH-86: the order, move up and pause that the buttons press.
Needs from ACH-93: the waiting, the briefs and the answers that the buttons press.
Needs from ACH-80: the log that a ticket shows.
Needs from ACH-79: the checklist with the two columns that a ticket shows.
Needs from ACH-76: the numbers and their rules.

Preview: /#/overview

Short name: Pages to steer the work

In one sentence: You see what is being built, what is next and what needs you, and steer it from your phone.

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

- **A brief in plain words.** What is happening, the bottleneck and the suggested fix.
- **Your own requests start straight away.** A normal request needs no extra yes. You see a massive one first, after it was split.
- **Every ticket has a log in plain words.** Each step shows the agent, model, effort, decision and reason.
- **Achentic sets the total number of agents.** From the machine's memory, processor and free disk at that moment. Helpers count too.
- **The order in the queue.** Breaking bugs first, then tickets that others are waiting for, then the oldest. You can move a ticket up, unless it needs another one first.
- **The queue has its own page.** In mission control, for the order of the tickets.
- **What the queue page shows.** All projects in one list: what is being built now, then what comes next, in order. Each waiting ticket says why it waits. A new ticket shows at once without a reload. One that comes in by a pull request on GitHub shows within a minute and waits for its merge.
- **A ticket that needs another one is locked.** You cannot move it ahead of the ticket it needs. The page says why, in plain words.
- **Move both up together.** The page offers this when a ticket is locked.
- **A pause button.** In mission control. You choose what to pause: one project, several or all of them. No new work starts there until you resume.
- **The places of the projects never go over the total.** The total always wins. The page shows how many are given out, and + asks which project gives one up when none is free.
- **Mission control gets a very simple new look.** Standard Tailwind, and the mine theme goes. Home shows what needs you and what is being built, and the queue has its own page. Under "needs you" stands only what really waits for you. A ticket that merges by itself says "Being merged", and tests show how far they are. Rules, languages, pausing and the number of agents sit in Settings. Features and the hive are tabs of a project. Everything else is behind a click.
- **No percentage for your Claude plan, for now.** Mission control shows whether there is room, and when the window starts again.

### The queue page

Its own page in mission control. It shows what is being built, what comes next and why, for all projects in one list. You can move a waiting ticket up, unless it needs another one first.

#### Needs your yes

Remember the last deck. First app. An idea from Claude

Read the brief

#### Being built now

Show spending per month. Second app. With the builder

Keep the streak after midnight. First app. With the judge

#### Next

1. The login page does not open. Second app. Breaking bug, so it is first. Waits for a free place

2. Save cards to a file. First app. Another ticket needs it. Waits for a free place

Move up

3. Sort by amount. Second app. The oldest. Waits for a free place

Move up

4. Choose which deck to save. First app. Waits for "Save cards to a file"**You cannot move this up alone. It needs the file that ticket 2 makes, so ticket 2 has to be merged first.**

Move both up

#### How the order is made

1. **Breaking bugs** Always first.
2. **Tickets you moved up** They go ahead of everything else, except a breaking bug.
3. **Tickets that others are waiting for** Finishing them lets more work start.
4. **The oldest** Everything else, in the order it came in.

A ticket that still needs your yes is not in this list. It stands at the top, with its brief.

**A ticket that needs another one first is locked.** You cannot move it ahead of that one, and the page tells you why in plain words, with the name of the ticket it needs. One press on "Move both up" moves the two together, in the right order.

The tickets here are made up. Today, mission control shows waiting tickets on the board, but you cannot change their order.

### Pausing

You choose what to pause: one project, several or all of them. No new work starts there until you press Resume.

**If something breaks in a paused project,** the fix waits too. You get an alert at once, so you can decide to resume.

#### What do you want to pause?

All projects

Pause

Second app. 2 tickets are being built

Pause

First app. Paused. 3 tickets wait

Resume

AchenticNothing is being built

Pause

#### Details

- You can also pause a single epic or a single ticket.
- An agent that is working finishes its step, so nothing is lost. Then its ticket waits.
- The places of a paused project go to the others until you resume.

The numbers are made up. Today there is no pause button. You have to ask Claude to stop a run.

### The buttons in mission control

| Button | What it does | Today |
|---|---|---|
| Move up | On the queue page. Puts a waiting ticket ahead of the others. Locked if it needs another ticket first, and then it says why | Missing |
| Yes, No, Ask me more | Decides about an epic, a ticket that you did not ask for, or a new rule | Missing |
| Pause and Resume | Stops new work from starting. You choose where: one project, several or all | Missing |
| Limits | Sets how many agents each project may use, within the total | Exists for tickets |
| Try again | Carries on from the saved work instead of starting over | Does that since version 2.9.0 |
| Preview | Opens the changed screen, and closes itself later | Works, but never stops by itself |
| New release | On the releases page, one per app. Makes a version from the test copy and puts it live | Only by asking Claude |
| Go back | Next to the current version. Puts the version before it live again | Only by asking Claude |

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

### One checklist, from the foreman to the judge

Every ticket has one checklist. The foreman writes it, so it is clear before the work starts what has to be true at the end. The judge goes by the same list, and you can see it on the ticket at any time.

1. **The foreman writes the lines** Each line says one thing that must work or be gone, and can clearly pass or fail.
2. **The checker reads them** A line that is vague or missing goes back to the foreman, also when nobody thought of something that can go wrong.
3. **The builder fills in what it made** For every line it says what it built or removed, and where.
4. **The judge tests every line** It knows what the builder says it made, but does not take its word for it. It tries each line itself, in the running app or program, and adds the proof.

| The foreman asked for | The builder made | The judge saw |
|---|---|---|
| Export gives a file with all cards | An Export button on the deck page | Pass. The file held all 212 cards |
| Pressing twice gives one file | The button waits until the file is ready | Fail. Two quick taps gave two files |
| The old export page is gone | Removed the page and its link | Pass. Nothing uses it any more |

One line failed, so this ticket goes back to the builder.

**Only the foreman can change the lines.** The builder and the judge cannot make the list easier.

#### Details

- If the builder made something that is on no line, it has to say so, and the judge looks at that too.
- For logins, keys, private data and money, the dangers the architect named become lines on the list.
- The checklist is point 1 of the judge's six points. The other five hold for every ticket, so the foreman does not write them again.

The example is made up. Today a ticket already has a check that the judge has to try, but nothing makes sure that it is there, and the builder does not answer it line by line.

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

### How many agents run at once

Achentic works out how many agents the machine can carry right now. You divide that number over your projects. Inside those limits, Achentic hands out the agents by itself.

#### Agents

**8 in total right now.** Set by Achentic. 6 are working.

Second app

−

5

+

First app

−

2

+

Achentic

−

1

+

8 of 8 are given out. Press + and you choose which project gives one up. Helpers count too.

#### Your Claude plan

There is room. The five-hour window starts again at 14:00.

#### This machine: machine

Memory: fine, 11 of 16 GB. Processor: 55% busy. Disk: 48 GB free.

All numbers here are made up. It shows what the view holds, not the final look.

#### What exists already

| Part | Today | What is still needed |
|---|---|---|
| One total for all agents | Exists. Helpers count too. You set the number by hand | Achentic sets it by itself |
| A limit per project | Exists. You set it with plus and minus | It counts tickets now. It should count agents, so that the project numbers add up to the total |
| Fair turns between projects | Exists. Projects take turns when places run short | Borrowing free places from another project |
| State of the machine | Exists. Shows memory, processor and free disk | Use it to set the total. Today it is only shown |
| How much of your Claude plan is used | Missing. Mission control shows only what runs would cost at list price, and says when the plan has run out | Show whether there is room and when the window starts again. Agents in the background get only that from Claude, no percentage. That was tried while planning |
| One settings view with all of it | Missing. Limits and the machine's state are in two different places | Bring them together |

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-95`. Do not push.
