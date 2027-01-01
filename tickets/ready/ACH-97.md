# Checks fit the size of the ticket

## Goal
A ticket gets only the work it needs. It is checked for what it built and what that touches, a second round looks only at the fix, and nothing formal costs a round. Inside that, the agents think for themselves. Only what is risky gets everything.

## Done-check (must be able to pass or fail)
1. **Short or deep, decided by code.** Before the judge starts, ordinary code reads which files the change touches, without tests, documents and work files. The round is deep when the ticket says `Security: yes`, when the change touches a protected file or a path that the project lists as `careful` in `achentic.json`, or when it has more than 20 files or 800 changed lines. `careful` is for the code that handles sign-in, permissions, keys, money, the data of the people who use the app, or deleting. Every other round is short: each line of the checklist, what uses the changed code directly, and the simple attacks that fit. The lists are read from the base branch, and the log of the ticket says "short" or "deep" with the reason.
2. **The browser only for pages.** The browser check runs only when the change touches a path that the project lists as `pages` in `achentic.json`. A project without that list keeps today's way. When it is left out, the log says so and the judge is told. Before Achentic releases a project that has the list, the check runs once on exactly what goes live, and when it fails nothing is released.
3. **A second round looks only at the fix.** A ticket that comes back, also from the round of all tests at GitHub, is judged on the last findings, the fix and what the fix touches. What was judged before counts. This is the judge's own rule, so no ticket needs a section for it. Only a ticket with `Security: yes` is judged from the start again.
4. **Only real problems fail a ticket.** That is one that could really happen to the person who uses the app. A rare combination is a note. The judge is no longer told to look for a case that nobody thought of.
5. **Form never costs a round.** A line missing in the judge's answer is asked for in the same session. A missing section in the builder's note, or a file left lying about, is put right without a new try. The builder leaves one short note, and a design note only on a ticket with `Hardness: hard`.
6. **Less extra hard thinking.** The builder of a hard ticket works at high. Extra high is left for the architect, for the judge of a ticket with `Security: yes`, and for the foreman when it splits massive work. Where this repository tells how to write a ticket, it says that a normal one has no `Effort:` line.
7. **Guide pages only when they change.** The documentation writer starts only when the judge's answer says that the owner uses the app differently or that a page is now wrong.
8. **The architect only for a real choice.** `Security: yes` no longer calls the architect by itself. A choice goes there when it is hard to undo and has more than one good answer. The texts of the architect, the builder and the judge say the same.
9. **Achentic's own lists.** `careful` holds the sign-in, the permissions of agents, and what deletes files or branches. `pages` holds mission control with every file of this repository that it loads, and a test fails when mission control loads one that is not on the list.

## Proof wanted
- `sh scripts/gates.sh quick` output, green, and for every line above a test that fails without the change.
- What the code decides for the last ten merged tickets of this repository, as a table: short or deep, with or without the browser.

## Known
- Stay as they are: a judge who did not build, one round of all tests at GitHub, the search for keys and unsafe code, and the owner's yes for work nobody asked for.
- The instructions are in `orchestrator/roles/`. They should end shorter than they are now. Take out what forces a step, and do not replace it with a new rule.
- The limits of 20 files and 800 lines are a first guess. Keep them in one place.
- Where this repository tells how to write a ticket, add: a checklist is a quick check of what is built, a small ticket has at most five lines, and none is about parts it does not touch.
- No new page, and no new setting besides the two lists.

Short name: Checks fit the ticket

In one sentence: A ticket gets only the checks it needs, and only risky changes get every one.

Change: improved

## Tests while you build
All tests run at GitHub before anything merges. This replaces every line in `CLAUDE.md` and in your instructions that asks for a full round on the machine.

- **Builder:** run `sh scripts/gates.sh quick`, `node --test orchestrator/test/private-names.test.mjs`, and only the test files that cover the code you changed.
- **Judge:** do not run the project's tests. Work by the rules that this ticket brings in: a second round looks only at the fix, and only a real problem fails the ticket.

## Constraints
- A project without the two lists keeps its browser check as it is today.
- An agent that is unsure takes the most likely meaning, says so in its note and goes on.
- This repository is public. Nothing in it describes something that is unsafe today. Write that to `.verify-evidence/private-note.md`, which is not committed, and say only that there is a note.
- Do not edit gate or CI configuration, `CLAUDE.md`, `.claude/` or the scripts in `package.json`. If something there has to change, name it in your note.
- Commit locally on the branch `agent/ACH-97`. Do not push.
