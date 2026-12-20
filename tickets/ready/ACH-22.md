# Mission control shows a ticket that is waiting in its pull request

Depends on: ACH-21, ACH-19

## Goal
A ticket whose own pull request is open on GitHub (status `merging`, from ACH-21) reads on the page as what it is: built, verified, waiting for GitHub's checks. It does not ask the person for anything.

## Done-check (must be able to pass or fail)
1. A `merging` ticket sits in the Deploy chamber with the badge "In pull request" and the line "Pull request #<number> · waiting for GitHub's checks". The number is a link that opens the pull request in a new tab.
2. It is not counted in Needs you, and it gives no notice of a new need.
3. Its panel shows the same line and link. Merge and Send back are disabled with a tooltip that says GitHub merges it when its checks pass. Reject stays.
4. All tickets shows "In pull request #<number>" as its status.
5. When GitHub's check failed and the ticket went back to its builder, the panel's reason names the failed check, as the orchestrator recorded it.
6. For a project whose merges go through pull requests, the panel's sentence about merging no longer says that merging happens on this machine only and that nothing is pushed. It says the ticket gets its own pull request and GitHub merges it when its checks pass.
7. The top bar and the tabs count a `merging` ticket as in progress, not as finished.
8. At 1440, 1100 and 390 px nothing overlaps or is cut off.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The project's own check after the build, with a flow for steps 1 to 4 and 6 at the three widths. The made-up home gets one `merging` ticket.
- In the report: anything that was only reasoned about.

## Known
- Status and pull request number come from the orchestrator's state, added by ACH-21.
- Asked for by Yao on 2026-12-20 together with ACH-21.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-22`. Do not push.
