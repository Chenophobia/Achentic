# You see and steer all work on simple pages

## Goal
The owner sees at a glance what is being built, what is next and what needs a yes, and can steer all of it from a phone.

## Done-check (must be able to pass or fail)
1. Home shows two things: what needs the owner, and what is being built now. Queue is a page of its own in the menu. Only what goes no further without the owner stands under "needs you". A passed ticket says "Being merged" until it is in.
2. Work that ordinary code does is as visible as an agent: tests, the try in the browser, the wait for GitHub and the merge each say what runs, since when, and how far it is where that is known.
3. What needs the owner shows its brief with Yes, No and Ask me more. A disagreement shows both views. An epic is one entry with its progress and its tickets inside. The setting that switched the waiting off is gone, and the waiting is on.
4. The queue shows all projects in one list, with the real reason why each ticket waits. Move up is one press, and a ticket that needs another one offers Move both up. A new ticket shows without a reload, one from a pull request within a minute, and that one is not built before its merge.
5. Pause and Resume work for all projects, one, several, an epic or a ticket, and it is always visible what is paused.
6. A ticket opens with its brief, its checklist with what the builder made and the judge saw, its log, and how much of the code was read.
7. Settings shows the agents: the total, the parts with plus and minus, "8 of 8 given out", the state of the machine, and whether the Claude plan has room and when its window starts again. No percentage.
8. A run that stopped while tickets wait says so in one plain sentence with a Start button, and shows no command.
9. A press counts once and says in plain words when it did not work. No tickets, 200 tickets and a server that is gone each look right. Permission, order and sums come from the server, and a request without a sign-in is refused.

## Proof wanted
- For each line, a test that fails without the change, or a picture.
- Pictures of every changed page on a phone, a tablet and a computer, before and after.
- One ticket moved up, paused, resumed and approved by touch alone.

## Known
- The pages Home, Queue, Projects and Settings exist in the new look since 2.10.0. Go by what is there and bring what is missing. The design the owner approved decides how it looks.
- The server gives almost all of this already. What is missing belongs there, not in the page.
- The order is: breaking bugs, tickets the owner moved up, tickets others wait for, then the oldest. A ticket cannot move ahead of one it needs, and the page names that one.
- An agent at work finishes its step when its project is paused. A breaking bug in a paused project waits too, and the owner gets an alert.
- The places of the projects never add up to more than the total. When all are given out, plus asks which project gives one up. Helpers count too.
- A brief says what is happening, what causes it, the suggested fix, whether the owner would notice, and the advice.
- The owner took "ready to merge" under "Needs you" for a question to answer, and could do nothing with a line such as "idle; idle; merging; idle".
- GitHub is asked for open pull requests once a minute since ACH-66. That a real one shows up was never tried.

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
Run `sh scripts/gates.sh quick`, the test files that cover the code you changed, the browser flows of the pages you changed and `node --test orchestrator/test/private-names.test.mjs`. GitHub runs all tests once before the merge, so no agent runs them all here. A test that only ran out of time is run alone first.

## Constraints
- What works today keeps working. A project that is not touched behaves as before.
- This repository is public: no key, private detail or open hole in the code, a ticket, a log or a picture.
- Nothing on the line ever writes a GitHub issue. Issues are only read.
- Every screen works on a phone, a tablet and a computer, with a finger and with a mouse. Clear before pretty.
- Do not edit gate or CI configuration, `CLAUDE.md`, `.claude/` or the scripts in `package.json`. If something there has to change, name it in the build report.
