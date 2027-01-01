# Your records are kept in one folder you choose

## Goal
The records worth keeping are saved in a folder the owner chose, and nothing is lost when it cannot be read.

## Done-check (must be able to pass or fail)
1. A setting names one folder for notes and records, `ACHENTIC_NOTES`, with a folder in it for each project. Decision log, release lists, the list of mistakes and the descriptions of finished tickets are written there as plain Markdown, with links between a ticket, its epic, its feature and its decisions. No copy stays on the internal disk or in the repository. A test looks for one.
2. Mission control reads all of these from that folder. No code still writes or reads `docs/ADR.md` in a project whose log has moved.
3. A command moves the decision log and the records of an existing project. It shows every change first, and removes the old place only when the new one is complete.
4. When the folder cannot be read, the owner gets one alert, no new ticket and no release starts, and a running ticket waits at the point where it needs the folder. A ticket marked as breaking still goes through, and what it has to write is written when the folder is back. After that everything goes on by itself. A test takes the folder away and returns it, and nothing is lost or doubled.
5. The folder is its own Git repository with its history beside it on the same disk, so an old version of a note can be read again. It is not sent anywhere.
6. Before anything is saved there, code looks for keys. A test puts a key into a note, and it is refused with the name of the note and never the value.
7. When the setting is empty, everything stays where it is today.
8. macOS can ask for permission the first time a background service opens an external disk, and until somebody answers, the read hangs. So every look at the folder has a time limit and happens outside mission control's own process. When the limit is reached, the page keeps working and the owner gets one alert that says what to allow, and where. A test uses a folder that never answers.
9. The tests make their own stand-in folder. They pass at GitHub, where no such disk exists, and never touch the real one.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.

## Known
- The folder can be on an external disk. No keys ever go there. macOS may ask once whether a background service may use that disk, and only the owner can allow it, so the setup guide says so.
- The setting and the folder are private to the machine. Name neither the disk nor the path in the repository.
- A backup of the folder on GitHub is wanted later, not now. Build nothing for it.
- ACH-85 brings the clean-up of the disk at the same time. This ticket deletes nothing but the old place of a record that was moved completely. When in doubt, keep it and say so.
- ACH-84 waits for this ticket and brings the notes themselves.
- Extra high effort, because it moves records, and a mistake could lose them for good.

Short name: Records in one folder

In one sentence: Your records are kept in one folder you choose.

Change: new

Effort: xhigh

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

- **What stays after a clean-up.** Code, the README, the notes and decision records, the description of every ticket, release lists, the live version and the one before it, and your apps' data. The full list.
- **Notes and records live only on that disk.** Notes, decisions, release lists, the list of mistakes and the descriptions of finished tickets, with no copy on the machine. Every agent looks them up there.
- **The backup of that disk comes later.** A private place on your GitHub, but not in the first build.
- **Without that disk, new work waits.** You get an alert. Nothing new starts, and running tickets wait before the docs writer. Only a breaking bug is still fixed.

#### Where the records are kept

Only on a disk you chose, so they do not fill the disk of the machine.

- **What goes there:** the decision records, the release lists, the list of mistakes, the descriptions of finished tickets, and the notes of every project.
- **What stays on the machine** is work that is not finished, such as the log of a ticket until it is live. The clean-up then deletes it.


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
