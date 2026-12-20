# Give Achentic its own browser check of the mission control page

Depends on: ACH-9

## Goal
After every build of an Achentic ticket the mission control page is opened in a real browser and clicked through, so a change that reads right in the code but is wrong on the screen is caught before the verdict.

## Done-check (must be able to pass or fail)
1. `node tools/verify/drive.mjs all`, run from the repository's root, starts mission control on a free port against a made-up home, drives it in headless Chrome, prints one line per flow and width with PASS or FAIL, and exits 0 only when every one passed. It needs no npm package and no network.
2. It finishes in under three minutes on the Mac mini, leaves no process behind, also when a flow fails, and two of them can run at the same time without sharing a port or a folder.
3. Chrome is started headless and with its sound muted.
4. Evidence goes to `.verify-evidence/`: a screenshot per flow and width, and the text that was printed. That folder is ignored by git, so the repository stays clean after a run.
5. The flows, each at 1440, 1100 and 390 pixels wide unless it says otherwise:
   - Loading: the top bar shows Needs you with its count, Overview, All tickets and the help button; there is no + New ticket and no Wall; no notice shows in the nine seconds after the load.
   - Needs you: a click opens the panel with its cards; Escape, a click outside and a second click on the button each close it.
   - A need that arrives while the page is open: a ticket in the made-up home turns blocked, and within the time the page takes to ask again the count goes up by one and the notice names the ticket.
   - Tabs: a click on a project's tab leaves only that project's tickets in the chambers, marks the tab and puts the project in the page address; loading that address again opens on the same project; an address with an unknown project shows All.
   - Done: the sixth chamber is headed Done, has one group per project with a finished ticket, and "+N earlier" opens All tickets for that project.
   - Overview: the button opens it with one card per project, Machines and Activity; Escape and a second click close it.
   - A ticket: a click on a card and a click on a gold bar each open the ticket's panel, and its close control closes it.
   - Nothing on the page asks another host for anything, and the browser's console shows no error, in any flow.
6. At 390 pixels wide the heading of Overview and the whole first card are visible below the top bar and the tabs. Today about 80 pixels of them are hidden. The flow for it fails on today's page, and this ticket fixes the page so it passes.
7. A flow that does not find what it expects prints FAIL with what it expected and what it found, and the command exits with something other than 0.
8. `mission-control/README.md` says how to run the check, how to add a flow, and that a ticket which changes the page adds or updates its flow.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The output of `node tools/verify/drive.mjs all`, every line PASS. The builder's sandbox cannot start Chrome, so the orchestrator runs it after the build and puts the output in `.verify-evidence/orchestrator-drive.txt`. Read that file. When a flow fails there, fix the flow or the page and say which it was.
- For step 7: a test that needs no browser and fails without the change, giving the part that judges a flow a page that is wrong. And when the orchestrator's run of the check fails during this ticket, keep that output in the report.
- In the report: any flow that could not be made reliable, and what it leaves unchecked.

## Known
- The orchestrator already runs `node tools/verify/drive.mjs all` after every build and before every merge of a project that has that file (`verify` in `orchestrator/lib/pipeline.mjs`), outside the sandbox, and a failure goes back to the builder. Achentic's own repository has no such file at its root, so the verifier marked nearly every page step of ACH-1 to ACH-5 "N/A, no browser".
- Looking at those tickets by hand in a browser on 2026-12-19 and 2026-12-20 found four things no test had caught: a notice on every load, the chosen project lost on reload, Overview covering the top bar on a phone, and the 80 hidden pixels of step 6.
- `examples/tiny-notes/tools/verify/` holds a check of this kind that needs no npm package: `lib/cdp.mjs` talks to Chrome directly and `lib/harness.mjs` starts and stops the app and Chrome. Start from it. It does not mute Chrome; this one must.
- `mission-control/test/support/demo-home.mjs <folder> --live` makes a made-up home with two projects. With `--live` it keeps rewriting that home, which undid a ticket turned blocked by hand in an earlier try. Give the flows a way to change the home that holds.
- When the orchestrator builds two tickets at once it gives each run its own `PORT` and `ACHENTIC_PORT`.
- Sound must never play on the Mac mini.
- `.github/` cannot be changed by a ticket, so this check does not run on GitHub.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-11`. Do not push.
