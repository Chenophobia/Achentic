# Take + New ticket out of mission control

Depends on: ACH-6

## Goal
Mission control shows the work and takes the person's decisions. It no longer files tickets.

## Done-check (must be able to pass or fail)
On the mission control page, run against the made-up demo home with `--live`:
1. The top bar has no + New ticket button. The form it opened is gone from the page, with its styles, its script and any keyboard shortcut for it. The remaining buttons close up: Needs you, Overview, All tickets and the help button.
2. The server no longer files tickets. The request that did, `POST /api/apps/<project>/tickets`, is answered as any unknown address is and writes nothing into the project's `inbox` folder. `fileIdea` and the code only it used are gone.
3. A file that is already in a project's `inbox` folder, or is put there by hand, still shows in Plan as an idea that has no number yet, and its panel still opens.
4. The orchestrator still numbers and commits the files in the `inbox` folder at its next run. Nothing under `orchestrator/` changes.
5. Where the page told the person to file a ticket with + New ticket, such as the message for a project with no tickets, it now says where tickets come from: a file under `tickets/ready` in the project's repository.
6. The help on the page and `mission-control/README.md` no longer mention the form, and the README says how a ticket gets in.
7. Merge, Send back, Reject and Preview on a ticket work as before.
8. At 1440, 1100 and 390 pixels wide the top bar has no gap where the button was and nothing overlaps.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- A test that fails without the change for step 2: the request is refused and the `inbox` folder stays empty.
- A test on the page's text that fails without the change for step 1.
- The tests that covered filing a ticket from the page are removed or turned into the test for step 2. The tests for steps 3 and 4 stay green.
- In the report: for each step above, whether it was seen in a browser or only read from the code.

## Known
- Asked for by the owner on 2026-12-20: remove the new ticket system in mission control entirely. Read here as the button, its form and the server route behind it. The `inbox` folder itself and the orchestrator's numbering of what is in it stay, because tickets are still put there by hand.
- Today: the button sits in `#acts` in `mission-control/public/index.html`, the form is the block headed "New ticket", the route is in `post()` in `mission-control/server.mjs` and writes through `fileIdea` in `mission-control/lib/data.mjs`.
- The ticket before this one (ACH-6) changes the sixth chamber on the same page, and the one after it changes how project names are shown. Do neither here.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so.
- No browser can start in the build sandbox, and this repository has no browser check of its own. Say plainly which steps were only read from the code.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-8`. Do not push.
