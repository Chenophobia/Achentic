# An idea shows the id it will get from the moment it is filed

Depends on: ACH-11, ACH-10

## Goal
A ticket that was filed but not yet numbered reads on the page as what it is going to be, for example ACH-12, with its title. Never as "new".

## Done-check (must be able to pass or fail)
1. A file in a project's `inbox` folder is shown under the id the orchestrator will give it: the project's key and the next free number, the files taken in the order the orchestrator numbers them. With ACH-1 to ACH-9 in the repository and three files in the inbox, they read ACH-10, ACH-11 and ACH-12.
2. That id shows wherever a ticket's id shows: the card in Plan, Needs you, All tickets, the ticket panel, and `orchestrator.mjs status`.
3. Its status still reads Idea, and its title shows as any ticket's does. The label "new" is gone from the page.
4. The id shown and the id given are the same thing in the code: mission control and the orchestrator's numbering use one function for it, and a test runs both on the same folders and compares them, with tickets present under `tickets/ready`, `tickets/rejected` and wherever else a number can already be taken.
5. A ticket in the inbox that names another by `Depends on:` shows "Waiting for" that ticket, as a numbered ticket does.
6. When the orchestrator numbers an idea while the page is open, the card stays where it is, and a panel that was open on the idea stays open on the numbered ticket.
7. Opening the panel of an idea by its id in the address the page uses for it works, and so does the address the page wrote before this change for a ticket that has a number.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The test of step 4, and tests that fail without the change for steps 1, 3 and 5.
- A flow in `tools/verify/` for steps 1 to 3 and 6: the made-up home gets files in an inbox, the page shows their ids, the files are numbered the way the orchestrator does it, and the open panel stays. The orchestrator runs the flows after the build; read `.verify-evidence/orchestrator-drive.txt`.
- In the report: for each step, whether a flow covers it, a test covers it, or it was only read from the code.

## Known
- Asked for by the owner on 2026-12-20, after four ideas sat in Plan all labelled "new": future ideas should show ACH, or whatever project they are in, from the start.
- Today, in `mission-control/public/index.html`: `const label = (t) => (/^\d{13}-/.test(t.id) ? 'new' : t.id)`. An idea's id is its file name, thirteen digits of time and a slug. `inbox()` in `mission-control/lib/data.mjs` lists the files; `drainInbox` in `orchestrator/lib/pipeline.mjs` numbers them in file name order with `nextId` from `sensors/lib/tickets.mjs` at the start of the next run.
- + New ticket was taken out of mission control in ACH-8. Ideas are still put into the inbox folder by hand, often several at once with `Depends on:` lines that already name the ids they expect to get.
- The id shown is a forecast until the orchestrator numbers the file. It can only come out differently when someone commits a ticket by hand in between. Say that in `mission-control/README.md` in one line.
- ACH-11 added the browser check in `tools/verify/`. A ticket that changes the page adds or updates its flow.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-12`. Do not push.
