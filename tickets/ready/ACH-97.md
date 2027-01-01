# Checks fit the size of the ticket

## Goal
A ticket is checked for what it built and for what that touches, and for nothing else. A change without a page gets no browser check, and a small one is through in a few minutes. Only big or risky changes get everything.

## Done-check (must be able to pass or fail)
1. Before the judge starts, ordinary code reads from the change which files it touches, without tests, documents and work files, and decides what is checked. The round is full when the ticket says `Security: yes` or `Hardness: hard`, when the change touches a protected file or a path that the project lists as `careful` in `achentic.json`, or when it has more than 20 files or 800 changed lines. `careful` is for the code that handles sign-in, permissions, money, the data of the people who use the app, or deleting. Every other round is short. The lists are read from the base branch, so neither the builder nor the judge can change the answer, and the log of the ticket says "short" or "full" with the reason.
2. In a short round the judge tries each line of the checklist, what uses the changed code directly, and the simple attacks that fit the change. It does not search parts that the change does not touch. A full round is the judge's round of today, word for word.
3. The browser check runs only when the change touches a path that the project lists as `pages` in `achentic.json`. A project without that list keeps today's way. When it is left out, the log says so, and the judge is told.
4. Before Achentic releases a project that has a `pages` list, the browser check runs once on exactly what goes live. When it fails, nothing is released.
5. Achentic's own `achentic.json` has both lists: the sign-in, the permissions of agents and everything that deletes files or branches under `careful`, and under `pages` mission control with every file of this repository that it loads. A test fails when mission control loads a file that is not on the list.

## Proof wanted
- `sh scripts/gates.sh quick` output, green, and for every line above the test that fails without the change.
- What the code decides for the last ten merged tickets of this repository, as a table: short or full, with or without the browser.

## Known
- The round of all tests at GitHub stays as it is.
- The limits of 20 files and 800 lines are a first guess from the last tickets. Keep them in one place.
- The judge's instructions are in `orchestrator/roles/judge.md`. Keep one file, and add the short round as a part that is used only for a short round.
- Where this repository tells how to write a ticket, add one sentence: a checklist is a quick check of what is built, so a small ticket has at most five lines, and none about parts it does not touch.
- No new page and no new setting besides the two lists.

Short name: Checks fit the ticket

In one sentence: A ticket is checked for what it changes, and only big or risky ones get every check.

Change: improved

Effort: medium

## Tests while you build
All tests run at GitHub before anything merges. This replaces every line in `CLAUDE.md` and in your instructions that asks for a full round on the machine.

- **Builder:** run `sh scripts/gates.sh quick`, `node --test orchestrator/test/private-names.test.mjs`, and only the test files that cover the code you changed.
- **Judge:** do not run the project's tests. When the ticket was judged before, start with what changed since then.

## Constraints
- What works today keeps working. A project without the two lists notices only the short round.
- An agent that is unsure takes the most likely meaning, says so in its report and goes on.
- This repository is public. Nothing in it describes something that is unsafe today. Write that to `.verify-evidence/private-note.md`, which is not committed, and say only that there is a note.
- Do not edit gate or CI configuration, `CLAUDE.md`, `.claude/` or the scripts in `package.json`. If something there has to change, name it in the build report.
- Commit locally on the branch `agent/ACH-97`. Do not push.

## Notes from your review (2027-01-01 18:26)
From the agent watching this run, not from the owner. This ticket was started too early and was stopped before anything was built. Its text has changed since. Read tickets/ready/ACH-97.md again and start from the beginning.
