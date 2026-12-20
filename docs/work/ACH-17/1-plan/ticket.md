# A usage limit met by the verifier pauses the ticket instead of blocking it

Depends on: ACH-16

## Goal
When the verifier's own run stops at the account's limit, the ticket waits and is verified again when the limit is over. It is not blocked, and the tickets that depend on it do not stand still until a person steps in.

## Done-check (must be able to pass or fail)
All with the fake `claude` and a clock and a sleep the test controls.
1. A verifier run that fails with a limit message, such as "You've hit your session limit · resets 6:40am (Europe/Lisbon)", pauses the ticket. Its status is the paused one, not blocked, and its notice says it continues by itself and when.
2. When the limit is over the verifier runs again on the same build. The builder does not run again, the gates and the project's check are not run again unless the branch changed, and no attempt is counted.
3. The wait follows the same rules as a limit met by the builder (ACH-10): until one minute after the time the message names when that is within six hours, else `ACHENTIC_PAUSE_MINUTES`; it does not count against the daily cap; the file `waiting.json` names the ticket while the run waits.
4. The same holds for every other agent the orchestrator starts for a ticket: the arena's agents, the router and the judge. A limit message from any of them pauses the ticket and never blocks it.
5. A verifier run that fails for any other reason blocks the ticket as it does today.
6. A ticket that depends on a paused ticket is started as soon as the paused one has merged, in the same run.
7. Mission control shows such a ticket as Paused with the time it continues (ACH-13), not as Blocked, and it is not a need.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- Tests for steps 1 to 6, each failing without the change.
- The project's own check after the build, with a flow or a test for step 7.
- In the report: anything that was only reasoned about.

## Known
- What happened on 2026-12-20 at 03:21: ACH-8 had passed its build, the gates and the check on attempt 2 when the verifier's run met the limit. The log reads "verifier stopped the ticket: Verifier run failed: You've hit your session limit · resets 6:40am (Europe/Lisbon)" and then "blocked". Seven tickets that depend on ACH-8 stood still for three and a half hours, until a person put it back with `retry ACH-8 --keep`, which also ran the builder again for nothing. LJA-16 in the learn-japanese-anki project was blocked the same way at the same minute.
- Today, in `orchestrator/lib/pipeline.mjs`: only the builder's failure and the documentation writer's failure are tested against `LIMIT` and turned into a pause. A failed verifier run goes straight to `block`.
- ACH-10 changed how a paused ticket waits and what the daily cap counts. Build on it.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-17`. Do not push.
