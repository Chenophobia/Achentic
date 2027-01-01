# The disk stays free, and only what matters is kept

## Goal
The machine cleans up by itself after every merge and every release, and never deletes what is still needed.

## Done-check (must be able to pass or fail)
1. Right after a merge the ticket's working copy, previews, branches here and on GitHub, and temporary files are gone, while the run goes on. Nothing waits for the end of the run.
2. A ticket has exactly one branch on GitHub, `agent/<id>`, and works only there. Right after the merge that branch is gone on GitHub, and here together with its `kept/` and `stale/` copies. A pull request without a ticket is treated the same: once it is merged, its branch goes too, whatever it is called. A branch that is not merged, or got new commits after the merge, stays and is listed. A test has one of each.
3. A preview nobody used for an hour ends, and opening it again starts it.
4. After a release is confirmed live, everything inside its tickets is deleted: logs, checklist results, pictures and what the agents typed and read. The description of each ticket stays and opens in mission control. After a failed release nothing is deleted.
5. After a release only the live version of the app and the one before it are left as Docker images. Images of other programs are never touched. "Go back" still works, shown by a test.
6. What does not go: unmerged work, also when stuck, tickets that wait for a release, app data and backups, keys and settings, the list of mistakes, and the numbers behind the charts. A test puts each one there and finds it after the clean-up.
7. The owner's own chats with Claude are not touched, only sessions Achentic started.
8. A cancelled ticket is cleaned up at once and stays as a description marked as cancelled. Stuck work is listed with its size, and only the owner can delete it.
9. Mission control's server and `status` give the free space and what takes the most. Below 25 GB they warn, below 10 GB nothing new starts.
10. Each clean-up writes down what it deleted and how much space came free. One that fails is a warning in `status` and is tried again at the next merge.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- The free space before and after on a machine with real leftovers, and the list of what was deleted.

## Known
- Today the clean-up runs at the start and end of a run, saved outputs go after seven days, and old app versions and agent sessions are never deleted.
- ACH-81 brings the folder for records at the same time. This ticket keeps descriptions and lists where they are today, and that folder takes them over once its setting is set.
- Every deletion is for good. When in doubt, keep it and say so.
- Extra high effort, because it deletes things for good.

Short name: Cleaning up

In one sentence: The disk stays free by itself, and only what matters is kept.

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

- **Leftovers are deleted by rule.** Right after every merge, and again when a version is live.
- **What stays after a clean-up.** Code, the README, the notes and decision records, the description of every ticket, release lists, the live version and the one before it, and your apps' data. The full list.
- **Details of the clean-up.** A warning below 25 GB, what happens to cancelled and stuck tickets, and the list of mistakes kept apart.
- **Everything inside a ticket goes at the release.** The log, the decisions, what the agents did and their pictures stay until the version with the ticket is live, and are then deleted. Only the description stays.
- **One branch for each ticket.** The work of a ticket happens on that branch, and it is removed once the merge is in.

### Cleaning up

The machine has a small disk, and it fills up fast. So ordinary code cleans up by itself at two moments: right after every merge, and again when a version is live. No agent has to remember it.

#### Right after a merge

| What goes | What it is | Today |
|---|---|---|
| The working copy | The ticket's own copy of the project, with its installed packages, its built app and its test files | Goes at the start or end of a run, so it can stay for hours |
| Its previews | The app started from that copy to look at it, with its made-up data | A preview runs until somebody stops it |
| Its branches | The ticket's own line of changes, on the machine and on GitHub | Goes at the start or end of a run |
| Temporary files | What test browsers and checks leave behind | Goes after every try. That stays |
| Build leftovers | What Docker keeps to build faster next time | Goes at the start or end of a run, if older than a day |

#### When a version is live

This starts only after the new version runs and answers. If the release fails, nothing is deleted.

| What goes | What it is | Today |
|---|---|---|
| Old versions of the app | The packed copies the app runs from, called Docker images. The live one and the one before it stay | Achentic never deletes one |
| Everything inside the released tickets | The log with its decisions, the checklist results, what the agents typed, read and printed, and their pictures. Only the description of the ticket stays | Outputs go seven days after the merge. The full record of what an agent typed and read is never deleted |

#### What always stays

You left most of this list to me. That only the description of a ticket stays is your choice. Everything that is not on this list can go.

- The code, with its whole history on GitHub.
- The README, and on that disk the notes and the decision records.
- The description of every ticket, so you can look back in mission control at what was done.
- Tickets that wait for a release, with everything inside. You can still look things up until they are live.
- The feature list and the release lists.
- The live version and the one before it, because Go back needs it.
- The data of your apps, and its backups.
- Your keys and settings, and the rules Achentic has learned.
- Work that is not merged yet, also when it is stuck.
- The numbers behind the charts, such as cost and time per ticket.

#### Details

- Mission control shows the free space and what takes the most. It warns you below 25 GB. Below 10 GB nothing new starts, as today.
- The clean-up writes down what it deleted and how much space came free.
- If a clean-up fails, it tries again at the next merge and mission control shows it.
- A ticket you cancel is cleaned up at once. Only its description stays, marked as cancelled.
- Stuck work is never deleted by itself. Mission control shows its size, and you decide.
- A big choice by the architect is not lost, because it is written in the decision records of the project. Small choices go with the ticket.
- The list of mistakes is kept apart from the tickets. Otherwise nobody could see that a mistake came back.
- Your own chats with Claude are not touched, only the work of the agents.

## Notes from your review (2027-01-01 07:48)
From the agent watching this run, not from the owner. Fix the two findings of the last verdict first: a ticket cancelled during its build must never be merged and its agents stop, and a Docker error must be reported. Correct the two README lines the verdict names as well.

One more point belongs to this clean-up. A throwaway copy made with a plain `git clone` of a project has that project as its `origin`. When the copy merges a ticket or tidies up, it deletes `agent/<id>` at its `origin`, so in the real project. Git refuses that only for branches that are checked out, so a waiting ticket can lose its branch without a word and then starts from nothing.

Needed: at the start of a run, set `receive.denyDeletes` and `receive.denyNonFastForwards` to true in the project's own repository. This must not change anything when the repository is bare or when the setting is already there, and the run's own clean-up must keep working. Add one test: make a copy, let it push a branch deletion to its origin, and show that the original keeps the branch.

## Added 2027-01-01: which tests run on the machine

The owner decided that all tests run at GitHub, before anything merges. This replaces every line in this ticket, in `CLAUDE.md` and in your instructions that asks for a full round on the machine. A full round here slows every other ticket down, and its timing tests fail for no reason while the machine is busy. Nothing merges without it: GitHub runs every test on the exact code first.

- **Builder:** run `sh scripts/gates.sh quick` and only the test files that cover what you changed. Do not run them all, also not at the end.
- **Both:** always run `node --test orchestrator/test/private-names.test.mjs` as well. It reads every file, takes a few seconds and is not part of the quick checks.
- **Judge:** where your instructions say `sh scripts/gates.sh`, run `sh scripts/gates.sh quick`, then only the test files that cover the change. Use the time for the running app and for trying to break the change. A full round that was not run on the machine is not a fault of the ticket.
