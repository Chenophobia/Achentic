# The number of workers at work is right everywhere

Short name: The right number of workers
In one sentence: Mission control counts only workers that are really at work, and the total holds for every kind of helper.
Change: fixed

## Goal
Since ACH-64 there is one total for all workers, and mission control shows how many are in use. Two places do not agree with it yet. The header counts a ticket that only waits for a free worker as a worker, so it says "5 working" while everything is paused and nobody works. And a skill that runs as an agent of its own is not counted at all, so it could go over the total.

## Done-check (must be able to pass or fail)
1. While every ticket waits for a free worker or is paused, the header does not count them as working, and neither does the role they wait in. The line about how many tickets are running stays as it is.
2. A ticket that really runs its gates or its check still counts as working in that role, and an agent at work counts as before.
3. The picture of a waiting ticket shows which step comes next without showing that step as being at work.
4. A skill that starts an agent of its own counts as a worker for as long as it runs. When no worker is free it is refused, in the same plain words as any other helper, and the agent that asked does the work itself.
5. If the installed Claude Code gives no way to see such a skill, step 4 is replaced by a sentence in `orchestrator/README.md`, under "How much is worked on at once", that says what is not counted. The build report then says how it was tried.
6. `docs/05-unverified.md` no longer says that helpers were never counted or refused in the installed Claude Code.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The names and output of the tests for steps 1 to 4. The test for step 1 fails on the code as it was before.
- Pictures of the header, on a phone and a computer, with four tickets paused and with four at work.

## Known
- Seen on 2026-12-31 in a trial with real agents: total 0, four tickets waiting for their review, no agent running. The header said "5 working", made of "Auto check: 4 working" and "Logistics: 1 working". The Workers page rightly said "0 of 0 workers".
- `headcount` in `mission-control/lib/workforce.mjs` adds every member of a ticket's crew that is `working`. `mission-control/lib/crew.mjs` keeps the gates `working` until the next step starts.
- The run logs `<ticket>: waiting for a free worker` when a step has to wait.
- In the same trial helpers were counted and refused correctly: with a total of 2, one of two helpers ran, and the builder was told to do the other one's work itself, and did.
- The skill gap comes from the review of ACH-64: a skill marked `context: fork` starts its agent through the `Skill` tool. No installed skill does this today.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch this ticket is built on. Do not push.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-73`. Do not push.
