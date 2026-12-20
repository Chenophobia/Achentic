# A live view of what each builder is doing, with its log

Depends on: ACH-13

## Goal
While agents work, the person can watch what each one is doing step by step, and afterwards read back what a finished run did, without opening files on the machine.

## Done-check (must be able to pass or fail)
1. The server gives the steps of a ticket's runs: `GET /api/apps/<project>/tickets/<id>/log`. A step has the time, who did it (the lead of the run by its role: builder, verifier, documentation writer, or a helper agent by its description), and what it was: a tool with a short description of its input, the first line of something the agent said, or a line the orchestrator logged about the ticket. Steps come oldest first. `after=<the last step seen>` gives only newer ones, and the answer is capped at 200 steps.
2. The output of a tool is never part of a step. A step's text is cut at 160 characters.
3. The panel of a ticket that is being worked on has a Live section: the steps of the run in progress, the newest at the bottom, with the time and who. It asks for new steps every three seconds while the panel is open and the ticket is being worked on, and stops asking when the panel closes.
4. The list stays at the newest step as steps arrive. Once the person scrolls up it stays where they put it, and a "Jump to newest" control appears and goes away again at the bottom.
5. Each earlier run listed in the panel (builder 1, verifier 1 and so on) has a "Show log" control that opens that run's steps in the same form, without the refreshing.
6. Overview's Activity lists every ticket that is being worked on, in the shown projects, with who is on it and its last five steps, kept up to date. A click on one opens that ticket's panel at the Live section.
7. When two tickets are built at once, each shows its own steps and never the other's.
8. A run whose session record cannot be found shows the orchestrator's lines for the ticket and one line saying the agent's own record was not found.
9. At 390 pixels wide the Live section and the Activity list stay readable: a step wraps to at most two lines and nothing overlaps.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- Tests that fail without the change for steps 1, 2, 7 and 8, on session records made for the test, one of them holding a tool output that must not appear in any step.
- Flows in `tools/verify/` for steps 3 to 6, with the made-up home holding a run in progress whose record grows while the page is open. The orchestrator runs the flows after the build; read `.verify-evidence/orchestrator-drive.txt`.
- In the report: for each step, whether a flow covers it, a test covers it, or it was only read from the code.

## Known
- Asked for by the owner on 2026-12-20, in these words: "A live view of what each builder is doing right now, with its log."
- Today the page shows only the last action of a run in progress: on hover over a card, in the panel under "Working on it now", and in Overview's Activity. The source is `liveAction` in `mission-control/lib/transcript.mjs`, which reads Claude Code's own session records under the Claude home, the folder for the ticket's worktree or for the repository. `activity` and `summarise` there already list a session's tool uses, and `subagents` its helper agents. The orchestrator's own lines for a ticket come from `mentions` in `mission-control/lib/data.mjs`.
- A finished run's session id is kept with the run in `runs.jsonl` and is how the panel finds its record today (`runDetail`).
- Session records can be several megabytes. `activity` already remembers a parsed record until the file changes. Asking every three seconds must not parse a whole record each time.
- The records hold everything an agent read, including file contents. That is why step 2 keeps tool output out.
- ACH-11 added the browser check in `tools/verify/`. A ticket that changes the page adds or updates its flow.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-14`. Do not push.
