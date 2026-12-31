# Achentic sets the number of agents by itself

## Goal
The machine is always busy but never overloaded, and the owner only divides the places over the projects.

## Done-check (must be able to pass or fail)
1. The total of agents, helpers included, goes up by one while memory, processor and disk are fine and work is waiting, and down when memory is tight or the processor is full. A test with made-up readings shows both.
2. When the total goes down no running agent is stopped. Only new starts wait. Below 10 GB free nothing new starts.
3. The owner divides the total over the projects with plus and minus, in agents and not in tickets. The parts never add up to more than the total, and the total always wins.
4. Today's Workers page is repaired with as little change as possible. It shows how much is given out, such as "8 of 8 given out", apart from how many are working. Plus with nothing left to give asks which project gives one up, and changes both in one step. Code refuses a sum over the total also when it comes from a command or from two open pages at once.
5. Numbers saved by an earlier version may add up to more than the total, for example 2, 2 and 6 with a total of 8, and they count tickets. The first start fits them in fairly, no project falls to 0 that was not at 0, and the page says once what was changed.
6. When the total drops, every project gives up a fair share but keeps at least one while there are enough.
7. A project may borrow a place another one does not use. The place goes back when the ticket in it is finished, and no running ticket is stopped for it.
8. Mission control's server gives the total, the parts, the state of the machine and how much of the Claude plan is used in the five-hour window and in the week.
9. The use of the plan comes from Claude itself. If it cannot be read for agents in the background, the answer is "not known" with the time it was last known. It never shows a guess as a fact.
10. The total never swings up and down with every reading: with steady readings it stays put.
11. The background service of mission control finds the macOS command that reads the memory, also on a new installation and in the development copy. A test starts it with the short search path a background service gets.
12. "Working" in the header counts agents only, and never a sensor. With two sensors on and nothing being built it says 0.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- A picture of the Workers page before and after, on a phone and on a computer.
- A log of the total over a real run with several projects.

## Known
- In 2.9.0 the total always wins while tickets start, because `admit` and `takeWorker` count against it. But `setLimit` saves every number by itself and never looks at the sum, and the page does not say that the parts are more than the total. The total counts agents and helpers, a project's cap counts tickets, and one ticket can use several agents.
- The total is set by Achentic, so the page offers to take a place from another project and not to raise the total.
- A limit in total and per project, the count of helpers, and the state of the machine exist already, set by hand. The state of the machine is only shown today: tight memory does not hold back a single start. This ticket makes it count.
- The Workers page gets its new look later. Change here only what makes its numbers right.
- Claude Code gives the plan's percentages to its status line. Tried on 2026-12-31 with Claude Code 2.1.212: a run in the background (`claude -p`) never calls the status line command. With `--output-format stream-json --verbose` it sends one `rate_limit_event`, in that run with `status` (`allowed`), `rateLimitType` (`seven_day`) and `resetsAt`, and without any percentage. The builder's sandbox cannot reach Claude, so build on this record and test with made-up ones.
- The new look (ACH-77) is built at the same time and changes the same page. Whoever is merged second keeps the corrected numbers of this ticket.

Short name: Number of agents

In one sentence: Achentic decides how many agents the machine can carry, and you divide them.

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

- **Achentic sets the total number of agents.** From the machine's memory, processor and free disk at that moment. Helpers count too.
- **You divide the total over your projects.** In mission control, for example 5 for one app and the rest for the others.
- **Achentic hands out the agents by itself.** Inside your limits, as the work needs them.
- **One settings view in mission control.** Your Claude plan, how everything is working, the machine and the limits.
- **When the total drops, nothing running is stopped.** Only new starts wait.
- **How the total moves.** One up while all is fine, down when memory is tight or the processor is full.
- **Projects may borrow free places.** From each other, until the owner of the place needs it back.
- **How a borrowed place goes back.** When the ticket in it is finished. No running ticket is stopped for it.
- **The places of the projects never go over the total.** The total always wins. The page shows how many are given out, and + asks which project gives one up when none is free.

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

This five-hour window: 40% used

This week: 62% used

#### This machine: machine

Memory: fine, 11 of 16 GB. Processor: 55% busy. Disk: 48 GB free.

All numbers here are made up. It shows what the view holds, not the final look.

#### What exists already

| Part | Today | What is still needed |
|---|---|---|
| One total for all agents | Built, but not live. Helpers count too. You set the number by hand | Achentic sets it by itself |
| A limit per project | Built, but not live. You set it with plus and minus | It counts tickets now. It should count agents, so that the project numbers add up to the total |
| Fair turns between projects | Built, but not live. Projects take turns when places run short | Borrowing free places from another project |
| State of the machine | Built, but not live. Shows memory, processor and free disk | Use it to set the total. Today it is only shown |
| How much of your Claude plan is used | Missing. Mission control shows only what runs would cost at list price, and says when the plan has run out | Show it. Claude Code gives the percentage for the five-hour window and the week to its status line. Whether agents in the background get it too has to be tested |
| One settings view with all of it | Missing. Limits and the machine's state are in two different places | Bring them together |

### From start to finish

Mission control has no fixed order. Each line says when it happens.

| What happens | Who decides | What it looks at | What follows |
|---|---|---|---|
| (All the time) Is there something for you? | Ordinary code | What waits for a yes, what is stuck and what is broken | **Something waits:** It stands on top, with its brief<br>**Nothing:** You do not have to do anything |
| (All the time) Where does each feature stand? | Ordinary code | The tickets that belong to it | Planned, being built, on the test copy or live. Nobody keeps this by hand |
| (When you want) How does a project hang together? | You | The hive: its features, and the lines between them | **You click a feature:** You see its note and its files |
| (All the time) Is there enough room on the disk? | Ordinary code | The free space | **Below 25 GB:** You get a warning<br>**Below 10 GB:** Nothing new starts |
| (When you want) How many agents may each project use? | You | The total that Achentic worked out | **You change it:** New starts follow the new number. Running agents finish<br>**You leave it:** It stays as it was |
| (When you want) Pause something? | You | All projects, several or one | **Pause:** Nothing new starts there. If something breaks there, you get an alert and the fix waits<br>**Resume:** Its tickets go back into the queue |
| (When the same mistake comes back) Make a new rule? | You | The mistake, the two tickets where it happened, and the rule that would stop it | **Yes:** It becomes a ticket, and counts once that is merged<br>**No:** It does not come back, unless the mistake gets worse |
| (When a rules pack changes) Is a rules pack still good? | Ordinary code | Mistakes put in on purpose, each time the pack changes | **All caught and nothing missing:** Ready<br>**Something missing:** Has gaps, and the page says what |

#### Step 8: Mission control

Beside the line, not a step in it. You, on any device

- Sees and steers everything: every step, every agent and every project.
- Has a settings view with your Claude plan, how everything is working, the machine, and the limits per project.
- Has its own page for the queue and the order of tickets.
- Has a releases page with your projects, their versions and what is new.
- Has a page with all rules, where new ones wait for your yes.
- Has a page that shows which languages Achentic supports, and whether each rules pack is good or not.
- Has a feature matrix for every project: all features and where each one stands.
- Has a tab for every project that shows its features as a hive: a net in 3D that you can turn and fly into.
- Shows every ticket as a card, and which agents are working on it.
- Shows each epic as one card with its progress, such as 3 of 5 done, and its tickets inside.
- Gives you the buttons listed further down, so you no longer have to ask Claude for them.
- Deletes leftovers by rule, after every merge and again when a version is live.

Comes out: You can see and steer everything from one page.
