# Mission control shows a run that is waiting, and a run that stopped with work left

Depends on: ACH-12

## Goal
When nothing is being built although tickets are ready, the page says so and says why: the run is waiting and goes on by itself at a stated time, or the run has stopped and someone has to start it.

## Done-check (must be able to pass or fail)
1. `/api/overview` gives for each project the state of its run, one of four: building; waiting, with the reason, since when, until when and the tickets, read from `waiting.json` in the project's folder; stopped with work left, with the number of tickets a run could start now or continue, when the last run ended and the reason from its last "run:" line in the log; or idle, when no run is active and nothing could be started.
2. A ticket held back only by a ticket that is blocked or waits for the person does not count as work left.
3. A ticket that is paused at the account's limit shows the status Paused and the time it continues, on its card, in All tickets and in its panel. Today it shows as Queued.
4. While a project's run is waiting, the top bar shows it where the working count is: the reason in a few words and the time it goes on, for example "Paused until 01:31, account limit" or "Daily cap reached, goes on at 00:00". The project's tab and its Overview card show the same state. It is not a need: Needs you does not count it and no notice is shown for it.
5. A project whose run stopped with work left is a need. Needs you counts it and shows a card for it with the project, the reason the run ended, how many tickets wait and the command that starts a run. The notice for a new need shows for it when it happens while the page is open, and not for one that was already there when the page loaded.
6. The need goes away within one refresh once a run is active for that project again, and so does the waiting state once the run goes on.
7. With All chosen every project's state shows; with one project chosen only that project's.
8. At 1440, 1100 and 390 pixels wide the top bar's text for a waiting run does not push the buttons out of place. Where there is no room it is cut short with an ellipsis and its full text is in a tooltip.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- Tests that fail without the change for steps 1, 2 and 3, on folders made for the test: a `waiting.json`, a log whose last run ended on the daily cap with a ticket ready, a ticket held by a blocked one, a project with nothing to start.
- Flows in `tools/verify/` for steps 4, 5 and 6, with the made-up home put into each state. The orchestrator runs the flows after the build; read `.verify-evidence/orchestrator-drive.txt`.
- In the report: for each step, whether a flow covers it, a test covers it, or it was only read from the code.

## Known
- Asked for by the owner on 2026-12-20: a run that stops on the usage limit or the daily cap should show in mission control and resume by itself when the limit resets. ACH-10 made the run wait and go on by itself and write `waiting.json`; this ticket is the page's half.
- What it looked like on 2026-12-19: the run ended at 23:26 on the daily cap with two tickets left, and the page showed those tickets as Queued and nothing else until someone noticed two hours later.
- `orchestratorRunning` in `mission-control/lib/data.mjs` tells whether a run holds the lock. `statusOf` there has no case for the orchestrator's status `resume`, which is why a paused ticket reads Queued.
- On this Mac mini a run is started with `~/.achentic/bin/run-tickets.sh <path to the repository>`. That path is this machine's own. The command shown on the card comes from a setting, `ACHENTIC_MC_RUN_COMMAND`, with `{repo}` standing for the project's repository, and without the setting the card shows `node orchestrator/orchestrator.mjs run --all --repo <the repository>`.
- The page has no button that starts a run, by design (`mission-control/README.md`: "There is no push, deploy or 'run now' button"). Keep it so in this ticket.
- ACH-11 added the browser check in `tools/verify/`. A ticket that changes the page adds or updates its flow.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-13`. Do not push.
