# The queue starts by itself, and you steer it

## Goal
An approved ticket starts by itself when a place is free, and the order can be changed and work can be paused.

## Done-check (must be able to pass or fail)
1. With nothing running, a ticket that becomes ready is started without any command, also after the machine restarts. The helper script that kept a run going for a limited time is gone.
2. The order is: breaking bugs, tickets moved up, tickets others wait for, then the oldest. A test with one of each starts them in that order.
3. Mission control's server gives one list over all projects: what needs a yes, what is being built and with which agent, then what comes next. Every waiting ticket gives its real reason: a yes, a free place, a named ticket, a paused project, or a release that goes out first.
4. Move up puts a ticket ahead of all but breaking bugs. A ticket that needs another one is refused with the name of that ticket, and moving both up puts the two in the right order.
5. Pause and Resume work for all projects, one, several, an epic or a single ticket. An agent at work finishes its step, then its ticket waits with its work saved. Nothing new starts there until Resume.
6. A breaking bug in a paused project waits too, and an alert is sent at once.
7. The places of a paused project go to the others until it is resumed.
8. Order and pauses are still there after a restart.
9. A finished ticket frees its place at once.
10. Two starts at the same moment never build one ticket twice.
11. Move up, pause and resume each have a command and a route in mission control's server, behind its sign-in. The buttons come with the pages.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- A run of an example project from an empty queue to a merged ticket without a command.

## Known
- Today a run has to be started, the lowest number goes first, and nobody can change the order or pause.
- A `Breaking: yes` line on a ticket marks a breaking bug. Tickets without `Approved:` that need one are the ticket about the owner's yes; until it is there, every ticket counts as approved.
- Starting a new epic while a release waits belongs to the ticket about releases.
- Extra high effort, because it is the heart of the line, and double starts or lost work would hurt every project.

Short name: The queue starts by itself

In one sentence: Tickets start by themselves, and one can be moved up or paused.

Change: new

Effort: xhigh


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

- **The order in the queue.** Breaking bugs first, then tickets that others are waiting for, then the oldest. You can move a ticket up, unless it needs another one first.
- **The queue has its own page.** In mission control, for the order of the tickets.
- **What the queue page shows.** All projects in one list: what is being built now, then what comes next, in order. Each waiting ticket says why it waits.
- **A ticket that needs another one is locked.** You cannot move it ahead of the ticket it needs. The page says why, in plain words.
- **Move both up together.** The page offers this when a ticket is locked.
- **A breaking bug stays first.** A ticket you move up goes ahead of all others, but not ahead of a breaking bug.
- **Building starts by itself.** An approved ticket starts when a place is free.
- **A pause button.** In mission control. You choose what to pause: one project, several or all of them. No new work starts there until you resume.
- **Details of pausing.** Also for a single epic or ticket. A working agent finishes its step, and the free places go to the other projects.
- **A breaking bug in a paused project.** The fix waits too, and you get an alert at once.

### From start to finish

The lines with a number happen every time, in this order, unless one says that it stops or skips ahead. A line without a number happens only in the case it names, and belongs to the number above it.

| What happens | Who decides | What it looks at | What follows |
|---|---|---|---|
| 1. May this ticket start at all? | Ordinary code | Whether something holds it back | **It needs another ticket first:** It is locked, and the page names that ticket<br>**Its project is paused:** It waits until you press Resume<br>**It starts a new epic while a release of that app waits:** It waits until the release is out<br>**Nothing:** It is ready |
| (Only when that disk is not connected) What may still start? | Ordinary code | Whether the notes can be read | **A breaking bug:** It starts. Its notes are written later<br>**Anything else:** It waits, and you get an alert |
| 2. How many agents can work now? | Ordinary code | Memory, processor and free disk of the machine | **All fine and work is waiting:** One more place<br>**Memory tight or processor full:** Fewer places. Running agents are not stopped<br>**Under 10 GB free:** Nothing new starts |
| 3. Which project gets the free place? | Ordinary code | The limits you set, and whose turn it is | **Below its limit:** It may take the place<br>**At its limit:** It may borrow a place another project does not use |
| 4. Which ticket is next? | Ordinary code | A fixed order: breaking bugs, tickets you moved up, tickets others wait for, then the oldest | The first one in that order starts by itself |
| (Only if you want) Move one up? | You | The queue page | **It is free:** It goes ahead of all others, except a breaking bug<br>**It is locked:** You can move both up together |
| 5. Give it its own copy | Ordinary code | Nothing to decide | The ticket gets its own copy of the project, and a builder starts |

#### Step 5: Checks

Ordinary code

- **TypeScript** checks the types: a number cannot end up where a text belongs.
- **Biome** is the linter. It reads the code without running it, and stops common mistakes, code that is too tangled, and untidy layout.
- **Our own small rules** stop comments in the code, and data from outside that is used before it is checked.
- **Knip** finds files, code and packages that nothing uses any more.
- **jscpd** finds code that was copied instead of shared.
- **The tests** run the code and compare the result with what it should be.
- **The screenshots** come from a hidden browser that opens the app, clicks through it and takes pictures. A project without screens has none.
- Every rule is listed with an example.
- Poteto's skills have no linter of their own. They are written advice for the agents, such as typescript-best-practices. An agent can forget advice, so our checks enforce part of it.
- If the checks or the judge keep catching the same mistake, her skill "correct" can turn it into a new type, rule or test. A change to the rules always needs your yes.
- Three security checks stop a ticket: keys in the code, unsafe code, and packages with known holes.
- Achentic gets the same checks as your apps. Today it only has the comment rule and the tests.

Comes out: All passed, or the exact reason it failed.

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
| Limits | Sets how many agents each project may use, within the total | Built for tickets, but not live yet |
| Try again | Carries on from the saved work instead of starting over | Starts over. The fix is built, but not live yet |
| Preview | Opens the changed screen, and closes itself later | Works, but never stops by itself |
| New release | On the releases page, one per app. Makes a version from the test copy and puts it live | Only by asking Claude |
| Go back | Next to the current version. Puts the version before it live again | Only by asking Claude |
