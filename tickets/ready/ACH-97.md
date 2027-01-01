# Checks fit the size of the ticket

## Goal
A small change is checked in a few minutes, and a big or risky one as thoroughly as today. Ordinary code decides which it is, from the change itself.

## Done-check (must be able to pass or fail)
1. Code measures every change before the judge starts, without tests, documents and work files. It is small with at most 6 files and 150 changed lines, unless the ticket says `Security: yes` or `Hardness: hard`, or the change touches a protected file or a path that the project lists as `careful` in `achentic.json`. Neither the builder nor the judge can change the answer, and the lists are read from the base branch. The log of the ticket says "small" or "full" with the reason.
2. The judge of a small change tries each line of the checklist, the simple attacks that fit the change, and what the changed code is used by directly. It does not search parts that the change does not touch. Everything else gets the judge's round of today, word for word.
3. The browser check runs only when the change touches a path that the project lists as `pages` in `achentic.json`. A project without that list keeps today's way. When it is left out, the log says so, and the judge is told.
4. Before Achentic releases a project that has a `pages` list, the browser check runs once on exactly what goes live. When it fails, nothing is released.
5. Achentic's own `achentic.json` has both lists: the sign-in and the permissions of agents under `careful`, and under `pages` mission control with every file of this repository that it loads. A test fails when mission control loads a file that is not on the list.

## Proof wanted
- `sh scripts/gates.sh quick` output, green, and for every line above the test that fails without the change.
- The size that the code gives for the last ten merged tickets of this repository, as a table.

## Known
- The round of all tests at GitHub stays as it is.
- The limits of 6 files and 150 lines are a first guess from the last tickets. Keep them in one place.
- The judge's instructions are in `orchestrator/roles/judge.md`. Keep one file, and add the short round as a part that is used only for a small change.
- Where this repository tells how to write a ticket, add one sentence: a small ticket has at most five lines, and each proves something that was asked for.
- No new page and no new setting besides the two lists.

Short name: Checks fit the ticket

In one sentence: Small changes are checked quickly, and big or risky ones as thoroughly as before.

Change: improved

Not waiting for ACH-96: Which Discord channel a message goes to plays no part in deciding how a change is checked, and no line of the checklist mentions messages.
Not waiting for ACH-93: How thoroughly a finished change is checked does not depend on who said yes to starting it, and any new mission control files can be added to the list when the two pieces of work are joined.
Not waiting for ACH-90: The size is worked out by ordinary code from the change, the ticket's own lines and two new lists, so no decision of the architect is used, even though both tickets edit some of the same files.
Not waiting for ACH-88: Measuring how big a change is and choosing a short or full check has nothing to do with limiting the memory of an agent's commands, and no line of the checklist relies on that limit.

Effort: medium

## Tests while you build
All tests run at GitHub before anything merges. This replaces every line in `CLAUDE.md` and in your instructions that asks for a full round on the machine.

- **Builder:** run `sh scripts/gates.sh quick`, `node --test orchestrator/test/private-names.test.mjs`, and only the test files that cover the code you changed.
- **Judge:** do not run the project's tests. When the ticket was judged before, start with what changed since then.

## Constraints
- What works today keeps working. A project without the two lists notices only the short round for small changes.
- An agent that is unsure takes the most likely meaning, says so in its report and goes on.
- This repository is public. Nothing in it describes something that is unsafe today. Write that to `.verify-evidence/private-note.md`, which is not committed, and say only that there is a note.
- Do not edit gate or CI configuration, `CLAUDE.md`, `.claude/` or the scripts in `package.json`. If something there has to change, name it in the build report.
- Commit locally on the branch `agent/ACH-97`. Do not push.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-97`. Do not push.
