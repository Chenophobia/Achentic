# Every agent has one file you can read and change

## Goal
Everything that makes an agent what it is stands in one file per agent, and the next ticket uses the file as it is then.

## Done-check (must be able to pass or fail)
1. Builder, docs writer, judge and every arena researcher each have one file with name, model, effort, tools, skills and instructions. No instruction, model or effort of these agents is left in the code. A search for the old texts finds nothing.
2. Changing the effort in one file changes how the next agent of that kind starts, and nothing else. A test starts it with the fake Claude and reads the arguments.
3. A tool that is not in an agent's file cannot be used by that agent.
4. The builder starts on Sonnet at medium effort, and at extra high on a ticket marked hard. The docs writer starts at low, the researchers on Opus at medium with a limit of 8 dollars and 15 minutes per round.
5. A builder's helpers run on Haiku for searching and on Sonnet for code, at low effort. A builder can start neither a helper on a larger model nor the arena inside pstack: a test tries both and is refused.
6. A project that brings its own docs writer file still uses that one.
7. Mission control's server gives the list of agent files in the reading order of the line, with model, effort and history, ready for a page that comes later.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- The arguments each agent was started with, before and after.

## Known
- Two agents already have a file of their own: the docs writer and the researchers. The others have their text in the code.
- Settings of the machine that name a model or an effort exist today. The file is the normal case, a setting of the machine wins only when it is set, and the log of the run says so when it does.
- The foreman, the architect and the checker come with tickets of their own, in the same form. The new text of the judge comes with the judge's ticket. Until it is there, move the present text over unchanged.
- Short names of models mean the newest model of that kind, as today.
- ACH-78 and ACH-79 are built side by side and share one form: an agent's file lies in the folder where the docs writer's file is today, with its settings (name, description, model, effort, tools, skills) in the header and the instructions below it.

Short name: One file per agent

In one sentence: You can read and change what each agent is told, in one file per agent.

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

- **One file per agent.** Instructions, model, effort and tools in one place.
- **Details of the agent files.** Shown on a page in mission control, and an agent can propose a change that only you approve.
- **Claude only for now, another AI possible later.** The one place that starts an agent stays separate, so another AI can be added there. Nothing for other AIs is built yet.
- **The builder runs on Sonnet 5.6.** Medium effort, and extra high for hard tickets. It starts with poteto-mode.
- **The docs writer runs on Sonnet 5.6.** Low effort. It writes only when something changed that matters, and otherwise does nothing.
- **The researchers run on Opus 5.6.** Medium effort, instead of Sonnet today.
- **Limit per researcher.** $8 at list price per round instead of $3. Still 15 minutes. Looked at again after the first arenas.
- **Effort for the builder's helpers.** Low.
- **Small clean-ups stay in the same ticket.** They do not become tickets of their own.
- **The code has to be good quality.** Working without you is no reason for weaker code. The checks and the judge hold every ticket to the same rules.

### One file per agent

Every agent has one file with everything that makes it what it is. When you want the judge to behave differently, you open the judge's file and nothing else. Today the instructions and the models are spread through the code of Achentic.

#### Example: the judge's file

| In the file | What it means | For the judge |
|---|---|---|
| Model | Which AI does the work | Opus 5.6 |
| Effort | How hard it thinks | Medium. Extra high for security |
| Tools | What it may do | Read, run the checks and use the app. It cannot change code |
| Skills | Ready-made working methods | Try-out and blast-radius. Interrogate for hard and security tickets |
| Instructions | What it must do, and what it must never do | The full text is in step 6 |

- The foreman, architect, checker, builder, docs writer and judge each get one. Every arena researcher gets a short one too.
- You can read and change them. The next ticket uses the changed file.

#### Details

- Mission control shows the files on one page, so you don't have to look for them in the project.
- Agents can propose a change to a file, but only you approve it.
- Every change is kept in the history, so you can go back.

### An agent is a file of instructions plus a model

The model does the thinking. The file says what the job is, which model to use, how hard to think, and which tools it gets. A tool that is not on the list cannot be used, so limits are set there and not only asked for in words.

Today the builder's and judge's instructions sit inside Achentic's code, and the foreman has no file at all. In this plan each agent has one file that you can read and change.

| Agent | Model | Effort | Runs on today | Why | May touch |
|---|---|---|---|---|---|
| Foreman | Opus 5.6 | Medium. Extra high for massive work | Does not exist | A wrong ticket wastes everything after it | Reads all, writes only tickets |
| Architect | Opus 5.6 | Extra high | Does not exist | These choices are expensive to undo | Reads only |
| Arena researchers | Opus 5.6 | Medium | Sonnet | Each one proposes a full design and criticises the others. The arena opens rarely, and only where quality matters most | Read only |
| Checker | Opus 5.6 | Medium | Opus, for the wait check | Has to see through a confident mistake | Reads only |
| Builder | Sonnet 5.6 | Medium. Extra high for hard tickets | Sonnet | Well-described work does not need the strongest model | Its own copy of the project |
| Builder's helpers | Haiku 5.5 for searching, Sonnet 5.6 for code | Low | Chosen by pstack, sometimes larger than the builder | Small jobs that happen often | What the builder may touch |
| Judge | Opus 5.6 | Medium. Extra high for security | Opus | Looks twice: at the code, then at the guide pages | Runs the app, changes nothing |
| Docs writer | Sonnet 5.6 | Low | Same as the builder | Simple writing about code that is settled | Only the guide pages |

When newer Claude models come out, the newest one of the same kind takes over. In the steps above, "strong" means Opus, "everyday" means Sonnet and "small" means Haiku.

Opus costs twice as much as Sonnet per word at list price, so it is used where a mistake spreads to everything after it. The foreman and the wider check add some usage to every ticket. How much is not measured yet.

### Every agent, today and in the plan

These are all the places where Achentic starts an AI. "Today" is read from the code of version 2.8.0.

| Agent | Its job | Skill it is started with | Today | In the plan |
|---|---|---|---|---|
| Foreman | Understands the request and writes the tickets | None. Its own instruction file | Does not exist. Claude in chat writes tickets, and the sensors fill in a fixed form | New |
| Architect | Decides what is hard to undo | None. Its own instruction file | Does not exist. The builder decides mostly alone | New |
| Arena router | Decides whether a ticket needs the arena, and picks the researchers | None | Exists, but is off unless a setting turns it on | Goes. The architect does this |
| Arena researchers | Two to four agents that each propose a design | None. One short file each | Exist. Used when a ticket asks for it | Keep, for the hardest choices |
| Arena judge | Picks the winning design | None | Exists | Goes. The architect does this |
| Wait checker | Asks whether one ticket really has to wait for another | None | Exists | Becomes the checker |
| Checker | Doubts the foreman's tickets and sees the whole board | None. Its own instruction file | Only the wait check exists | New |
| Builder | Builds one ticket | poteto-mode | Exists | Keep |
| Builder's helpers | Small jobs inside a build, such as searching the code | Chosen by poteto-mode | Exist. They can run on larger models than the builder | Keep, on everyday or small models |
| Judge | Tries to break the finished change | Its own instructions, the app's try-out skill and blast-radius. Interrogate for hard and security tickets | Exists, with poteto-mode. The code calls it the verifier | Keep the judge, with new instructions |
| Docs writer | Updates the guide pages | None. Its own instruction file | Exists, and writes before the judge | Keep, after the judge |

#### Step 4: Builder

Sonnet 5.6, medium effort. Extra high for hard tickets

- Several builders work at the same time. Each builds one whole ticket, in its own copy of the code, so they cannot get in each other's way.
- The effort follows the ticket: medium for normal, extra high for hard.
- It is one builder per ticket, not one per file. The files of one ticket depend on each other, so split work would not fit together.
- Starts from the list "Read first" in the ticket, not from the whole code.
- It may start small helper agents, on an everyday or small model.
- Removes before it adds. It starts with the list the foreman put in the ticket, looks for more in the code it touches, and only then writes new code.
- Nothing that is still used may break. The tests have to pass after the clean-up too.
- Its design note lists what went, or says why nothing could.
- These are two of Poteto's rules: "subtract before you add", and "laziness protocol", which means the smallest change that solves the problem. Achentic already gives every builder the first one today.
- Starts with Poteto's skill poteto-mode. That picks a way of working, such as feature, bug fix or refactoring, and loads her other skills only when the job needs them. Only the builder starts with it. In the drawing, its box carries the name.
- Writes a short design note before changing code.
- Says for every line of the ticket's checklist what it made.
- Follows the architect's decision if there is one, and does not reopen it.
- Changes only its own copy. It cannot merge, release or write tickets.

Comes out: A finished change and a short report.
