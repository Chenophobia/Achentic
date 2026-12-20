# The check after a build is whatever the project declares, not only a browser drive

Depends on: ACH-15

## Goal
Every project can have its real behaviour checked after each build, whatever kind of project it is: a web app is clicked through in a browser, a command-line tool has its commands run, a game has its screen compared. A project that declares nothing is built as today.

## Done-check (must be able to pass or fail)
1. The check is one command, found in this order: the setting `ACHENTIC_CHECK`, remembered for the project in `orchestrator.json` as the base and the gates are; else `sh scripts/check.sh` when the project has that file; else `node tools/verify/drive.mjs all` when the project has that file; else there is no check. `ACHENTIC_CHECK=off` means no check and is remembered.
2. The check runs where the browser drive runs today: after the gates of every build and before every merge, outside the sandbox, from the root of the ticket's checkout, with the same time limit and with `PORT` and `ACHENTIC_PORT` set when tickets are built side by side.
3. A check that exits with something other than 0, or runs out of time, sends the ticket back to the builder with the last 60 lines of its output, as a failed browser drive does today. A failed check before a merge undoes the merge, as today.
4. The output is kept with the ticket as `4-test/check.txt` and written to `.verify-evidence/orchestrator-check.txt` for the builder and the verifier to read. A ticket that was built before this change still shows its `4-test/browser.txt`.
5. What the builder and the verifier are told speaks of the project's own check and of that file, and no longer assumes a browser. With no check, the verifier is told there is none and marks what it could not check as today.
6. The review checklist on a pull request and the Test section of a ticket's panel in mission control say Check where they said Browser, and show which command ran.
7. A project with none of the three is built exactly as today: nothing extra runs, and nothing is logged about a check.
8. `docs/` gets one page on declaring a check, with a worked example for each of three kinds of project: a web app (flows in a browser, as in `examples/tiny-notes/tools/verify`), a command-line tool (a `scripts/check.sh` that runs the commands and compares what they print), and a game or other program with a window (a `scripts/check.sh` that starts it, takes a picture of the screen and compares it with a kept one). The page says the check must leave no process behind, must not need the network, and must never play sound.
9. The ticket panel in mission control no longer says "Nothing is pushed" or "Pushing and restarting the app are done by you" for a project that has a published branch remembered (`ACHENTIC_PUBLISH`, from ACH-7). For such a project it says that the end of a run pushes the base to that branch and opens the pull request, and that pulling the running copy and restarting the app are still done by a person. For other projects the wording stays.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- Tests that fail without the change for steps 1 to 5 and 7, with the fake `claude` and check commands made for the test: one that passes, one that fails, one that runs out of time.
- A test on the page's text, and a flow in `tools/verify/`, for steps 6 and 9.
- Achentic's own check, `node tools/verify/drive.mjs all`, still runs for Achentic's tickets through the third rule of step 1. Its output for this ticket is in `.verify-evidence/orchestrator-check.txt`.
- In the report: anything that was only reasoned about.

## Known
- Asked for by the owner on 2026-12-20: a check after every build is wanted, but not every project is a web app, so each project declares its own, and a project that declares nothing skips it.
- Today, in `orchestrator/lib/pipeline.mjs`: `verify` runs `node tools/verify/drive.mjs all` when that file exists, keeps the output under the name `browser`, writes `.verify-evidence/orchestrator-drive.txt`, and answers a failure with "Browser verification … exited N". `orchestrator/lib/agents.mjs` tells the builder that Chrome cannot start in the sandbox and tells the verifier to drive the app or read that file. `orchestrator/lib/review.mjs` and `mission-control/lib/data.mjs` read `4-test/browser.txt`.
- The check runs outside the sandbox because Chrome cannot start inside it. The same is true of a program that opens a window.
- The command comes from a setting or from the project's own files, which a ticket's builder can change. That is the same trust the gates and today's browser drive have: the verifier reads the change, and it did not write it.
- `mission-control/README.md` and the page written by ACH-11 name `.verify-evidence/orchestrator-drive.txt`. Bring them along.
- ACH-11 added the browser check in `tools/verify/`. A ticket that changes the page adds or updates its flow.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-16`. Do not push.
