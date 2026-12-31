# A finished ticket no longer waits while another one is worked on again

Short name: No waiting behind a clash
In one sentence: When one finished ticket clashes with work merged before it, the other finished tickets merge in the meantime instead of standing still.
Change: improved

## Goal
Finished tickets are merged one after the other. When the one whose turn it is clashes with the main branch, it goes back to its builder, and that whole extra round (building, checks, documentation, review) happens while it still holds the turn. Every other finished ticket waits for it, and its place in the run stands empty too. The more tickets run side by side, the more often this happens. A ticket that has to be worked on again gives up its turn and gets a new one when it is finished again.

## Done-check (must be able to pass or fail)
1. A finished ticket that clashes with the main branch goes back to its builder without holding up any other: a second finished ticket merges while the first is still being worked on.
2. The same holds when the main branch goes in without a clash but the result no longer passes the gates or the check, and the ticket needs its builder again.
3. No two merges ever happen at the same time, and what is merged has always been tested together with the main branch as it is at that moment. A ticket that comes back is brought up to date again on its new turn.
4. A ticket that keeps clashing is not passed over for ever: its rounds count as attempts as they do today, and once they are used up it is blocked with the reason, as today.
5. A place that becomes free while a ticket is worked on again takes up the next waiting ticket, and there are never more tickets in work than the run has places.
6. When the run is stopped, or the account's limit is reached, during such an extra round, the ticket continues afterwards from what it had, as today. The other finished tickets still merge.
7. It works the same whether tickets merge on this machine or through pull requests.
8. The log always says why a finished ticket is not merged yet: a line when it starts to wait, naming the ticket it waits for, and a line when it goes on. Mission control shows the same reason on that ticket. No finished ticket stands still without a word.
9. A ticket that fails its last attempt is recorded as blocked at once, with its reason, also while another ticket is being worked on again. Its place is then free as in step 5.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The names and output of the tests for steps 1 to 9. The tests for steps 1, 5, 8 and 9 fail on the code as it was before.
- The lines a run logs for two finished tickets of which the first clashes, before and after the change.

## Known
- `fleetBuild` in `orchestrator/lib/pipeline.mjs` waits for `landFromTree`, and `catchUp` in there runs the complete extra round. That is where the others are held up.
- Seen in the logs of three projects from 2026-12-20 to 2026-12-30: seven times a finished ticket waited behind another one's extra round, between 2 and 42 minutes. Two of them were in one evening, in a project with five tickets side by side.
- Seen twice more on 2026-12-31, on version 2.8.0. In a project with four places, a ticket passed its review at 07:58 UTC and stood still behind another one's rebuild with nothing in the log and its place empty, until the run was started again by hand at 08:02. In this repository a ticket failed its last attempt at 07:19 UTC, and more than 45 minutes later it was neither recorded as blocked nor replaced by the next ticket.
- One way to do it: a ticket that clashes goes back among the tickets being worked on, as if it had just failed a round, instead of being waited for in the turn.
- Bringing a ticket up to date without its builder, which is only the gates and the check again, may keep the turn. It takes minutes, and step 3 needs it.
- `orchestrator/test/parallel.test.mjs` already covers a ticket that clashes with one merged before it.
- ACH-64 changes how many tickets may be in work at once, in the same part of the code. Neither needs the other's result.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-69`. Do not push.
