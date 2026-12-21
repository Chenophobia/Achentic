# Mission control's own check drives a ticket that waits in its pull request

## Goal
ACH-22 made the page show a ticket whose pull request is open on GitHub. Its build left out the browser flow the ticket asked for, and its report said the check covered that state, which the verifier found to be false. Nobody has seen that state in a browser. This ticket adds the flow and fixes whatever it shows to be wrong.

## Done-check (must be able to pass or fail)
1. The made-up home (`mission-control/test/support/demo-home.mjs`) holds one ticket with the status `merging`, with a pull request number and address, in a project whose merges go through pull requests.
2. A new flow `merging` in `tools/verify/flows.mjs` runs at 1440, 1100 and 390 px and asserts, on the real page:
   - the ticket sits in the Deploy chamber with the badge "In pull request" and the line "Pull request #<number> · waiting for GitHub's checks", where the number is a link to the pull request's address that opens a new tab;
   - it is not counted in Needs you;
   - its panel shows the same line and link, Merge and Send back are disabled and say why, Reject is enabled;
   - All tickets shows "In pull request #<number>" as its status;
   - the panel's sentence about merging says the ticket gets its own pull request and GitHub merges it when its checks pass, and no longer says that merging happens on this machine only;
   - the top bar and the tabs count it as in progress, not as finished;
   - nothing overlaps or is cut off.
3. Whatever the flow shows to be wrong in the page is fixed here, and the report lists each fix with what was seen.
4. The entry for ACH-22 in `docs/05-unverified.md` is corrected: what was not proved then, and what this ticket proved.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The project's own check after the build, with the new flow passing at the three widths.
- In the report: anything that was only reasoned about.

## Known
- You cannot start a browser in the sandbox. Write the flow against the page's code, and expect the orchestrator's run of the check to send it back with what really happened.
- This ticket is the first that reaches master through its own pull request (`ACHENTIC_MERGE=pr` is on for this project since 2026-12-21). That is the orchestrator's business after the verdict. You still commit on the branch and do not push.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-24`. Do not push.
