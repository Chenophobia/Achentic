# A new ticket is never lost while a merge is being checked

Short name: No lost tickets
In one sentence: A ticket filed at the moment another one is being merged stays in the queue, even when that merge is taken back.
Change: fixed

## Goal
A ticket filed from mission control or the inbox is committed on the main branch. When a ticket is merged at that same moment and its checks then fail, the merge is taken back, and the commit of the new ticket can go with it. The ticket was logged as queued, but its file is then gone from the queue and from the inbox, without a word. What the owner filed must never disappear.

## Done-check (must be able to pass or fail)
1. A ticket filed while another one's merge is being checked is still in the queue after that merge was taken back.
2. The same holds when GitHub answers slowly while the ticket is being filed.
3. The same holds for whatever else a run commits on the main branch on the owner's behalf, such as notes on a ticket that is sent back and a ticket that is rejected.
4. A ticket is logged as queued only once it is really there. Its file leaves the inbox only after that.
5. The build report of ACH-69 and `orchestrator/README.md` say that filed tickets wait until no merge holds its turn. That sentence is true afterwards, or corrected.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The names and output of the tests for steps 1 to 4. The test for step 2 fails on the code as it was before.

## Known
- Found by the reviewer of ACH-69 on 2026-12-31 and reproduced with a slow stand-in for GitHub's program and a check that fails on the main branch. The code before ACH-69 has the gap too.
- `writeBase` in `orchestrator/lib/pipeline.mjs` checks that no merge holds the turn. Then `drainInbox` waits for an answer from GitHub before it commits, and a merge can take the turn during that wait.
- It needs merges on this machine instead of through pull requests, a project with a GitHub address, and a merge whose checks fail on the main branch.
- One way to do it: ask GitHub first and check the turn afterwards, or let the inbox take a turn of its own.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch this ticket is built on. Do not push.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-74`. Do not push.
