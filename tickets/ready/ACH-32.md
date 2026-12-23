# Fewer, bigger tickets: one ticket per goal, and a follow-up joins a waiting ticket instead of getting a new number

Short name: Bigger tickets
In one sentence: Tickets are now grouped by goal, and a follow-up can join a waiting ticket instead of becoming a new one.
Version: minor

## Goal
The owner on 2026-12-21: 32 Achentic tickets and 26 for the Japanese app in three days are too many, and many of them belong together. From now on the test is whether the owner would describe two pieces of work as the same result, in one sentence: if so they are one ticket, and a follow-up fix or a missing test joins that ticket while it is open instead of getting a new number. Work with another result gets a ticket of its own and builds beside the others. This ticket writes that rule where tickets get written and gives the inbox a way to add to a waiting ticket.

## Done-check (must be able to pass or fail)

### Part 1: the rule, written where tickets get written
1. A section "How big a ticket is" stands in `tickets/TEMPLATE.md`, `template/tickets/TEMPLATE.md`, `template/CLAUDE.md`, `intake/README.md` and the part of `orchestrator/README.md` that explains the inbox. It says these six things, in plain words, the same in every place (the two templates hold it as text above the first heading that a ticket writer deletes; the others may point to one full copy in `orchestrator/README.md` after stating points a and b themselves):
   a. The test: would the owner describe both pieces of work as the same result, in one sentence? If yes, they are one ticket, even across several screens ("the app works on iPhone and iPad" is one ticket, every screen included). If no, they are separate tickets that build side by side.
   b. Never group by what happens to be waiting, by which files are touched, or by who asked when. Unrelated work is not added to a waiting ticket to save a number.
   c. A follow-up joins its own ticket while that is open. A fix, a missing test or a small addition to a result that is not merged yet goes into that ticket: added to it while it waits (step 3), sent back with a note once it has started. After it is merged, it is a new ticket.
   d. `Depends on:` only when a ticket really needs the other one's result. Two tickets nobody has started that have the same result and depend on each other are one ticket.
   e. Split one goal only when it is too big to build and check in one go, and say so in the ticket.
   f. Before filing, read what is waiting (`orchestrator.mjs status`), apply the test, and tell the owner the number the work went into.
2. Both ticket templates gain these optional lines next to `Depends on:`, each with one sentence on what it does: `Add to: <id of a waiting ticket this belongs to>` (step 3), `Short name: <two to four words, as the owner would say it>` and `In one sentence: <what the owner can do now, in plain words>` (both are read by the Discord alerts). The template's own gates still pass (its docs check is `template/scripts/check-docs.mjs`; this repository has none at its root).

### Part 2: the inbox can add to a waiting ticket
New tests go in the orchestrator's pipeline tests.
3. An inbox file that holds a line `Add to: ACH-7` (read like `Depends on:`), where ACH-7 is in `tickets/ready`, has no entry in the run record and is not judged: when the inbox is taken in, no new ticket is made. The file's text, without its title line and without the `Add to:` line, is added to `tickets/ready/ACH-7.md` as a section `## Added <date>: <the file's title>` that stands before the ticket's `## Constraints`, with the file's own headings one level lower. The change is committed as `ACH-7: added: <the file's title>`, the log says `added to ACH-7`, the inbox file is gone, and the next new ticket gets the number it would have got without this file.
4. The same file when ACH-7 has started, is merged, is rejected or does not exist: it becomes a new ticket as today, its text keeps the line as `Follows: ACH-7`, and the log says in one line why it could not join (started, merged, rejected, or not a ticket here).
5. Before it is taken in, such a file takes no number: `status` shows it as `ACH-7: addition: <title>`, the ideas after it show the numbers they will really get, and mission control's data does not list it as a new ticket but gives ACH-7 a field `additions` holding the titles. A test covers `status` and the data.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests for steps 3 to 5, each failing without the change.
- In the report: the output of `status` for a made-up project with one joining file and one new idea in its inbox, and the ticket file after the joining file was taken in.

## Known
- `CLAUDE.md` in this repository is protected from tickets. The same rule goes into it by a separate pull request; do not try.
- A ticket that has started takes additions through the routes that exist: `retry <id> --keep --note`, or Send back with a note in mission control. This ticket adds no new route for that.
- Do not start mission control while you build this, and do not touch `mission-control/public/index.html`: other tickets are rebuilding that page. Showing `additions` on the page is not part of this ticket.
- The Discord alerts ticket is built beside this one and reads `Short name:` and `In one sentence:`. It does not touch the templates; this ticket does.
- On 2026-12-21 this ticket for a few hours also held Discord alert work that had nothing to do with it. The owner pointed out that this is exactly what point b forbids, and it was moved to a ticket of its own.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-32`. Do not push.
