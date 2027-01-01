# Mission control opens only for somebody who is signed in

## Goal
Nobody can open or steer mission control without being signed in, and it shows only the machine it runs on.

## Done-check (must be able to pass or fail)
1. A request that reaches mission control over the home network without a sign-in is refused, for reading and for every button.
2. The public address with its login in front, and the private network, still open it on a phone and a computer.
3. Mission control checks by itself that a request came through one of these two ways. A request that only claims so in a header, sent straight to its port, is refused.
4. On the machine itself the programs that belong to Achentic still reach it.
5. If neither way is set up, the start says in plain words what to do, and the page does not open to everybody instead.
6. The machine reporter, the page part for other machines, their routes and their tests are gone. The guide no longer mentions them.
7. The setup guide says how to turn this on, and how to get back in when a sign-in does not work.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- The answers to the same request over each way in, after the change.

## Known
- This repository is public. Read in the code how it is today, and describe it nowhere public: not in the design note, the build report, a commit or the pull request. They say only what is better now.
- A computer that still runs the old reporter gets a refusal. That is wanted, and it must not fill the log.
- Creating accounts, keys and access words stays with the owner.
- The other tickets add buttons that release and delete, so this has to be safe first.
- Extra high effort, because it is about who gets in.

Short name: Signed in only

In one sentence: Only you can open mission control, and it shows only the machine Achentic runs on.

Change: improved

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

- **Everything runs on the machine, for now.** No other computer builds tickets, and mission control shows only the machine. Your other devices are a way in: you chat with Claude and open mission control there. A second computer comes later.
