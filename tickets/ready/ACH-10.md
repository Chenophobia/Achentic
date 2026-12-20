# A run waits out the account's limit and the daily cap, and says that it is waiting

Depends on: ACH-7

## Goal
A run that meets the account's limit or the daily cap goes on by itself when the limit is over, and anyone can read from the project's folder why nothing is being built right now.

## Done-check (must be able to pass or fail)
All with the fake `claude` and a clock and a sleep the test controls.
1. Continuing a ticket that was paused at the account's limit does not count against the daily cap. Every other start counts as it does today.
2. When the limit message names the time the limit ends, the run waits until one minute after that time and then continues the ticket. The message "You've hit your session limit · resets 1:30am (Europe/Lisbon)" read at 22:26 Lisbon time waits until 01:31 the next day. A zone in the message is used; without one the machine's own zone is used.
3. When no time can be read from the message, or the time is more than six hours away, the run waits `ACHENTIC_PAUSE_MINUTES` as it does today.
4. `run --all` that can start nothing because the daily cap is reached, while a ticket is ready to start, waits until the next day begins by the machine's clock and then goes on. `run` without `--all` ends as it does today.
5. While a run waits, the file `waiting.json` in the project's folder under the Achentic home says why (the account's limit or the daily cap), since when, until when, and which tickets wait. The file is gone as soon as the run goes on or ends, also when the run is killed and the next run starts.
6. The lock is not held while a run waits, so a decision made in mission control is still carried out.
7. `ACHENTIC_MAX_PAUSES` still bounds the waits of one run. When they are used up the run ends.
8. When a run ends while a ticket is still ready to start or paused, the log's "run:" line says why it ended: the daily cap, the waits used up, or the reason it was skipped.
9. The notice for a paused ticket ("paused, it continues by itself") names the time it continues.
10. A ticket that is paused keeps the session it was in, and continuing it resumes that session, as today.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- Tests for steps 1 to 10, each failing without the change. For step 2 also these messages: "resets 3pm", "resets 11:45pm (America/New_York)", and one with no time in it.
- The settings list in the documentation says what the cap counts and how long a run waits.
- In the report: anything that was only reasoned about.

## Known
- What happened on 2026-12-19, from `~/.achentic/Achentic/orchestrator.log`: at 22:26 a builder returned "You've hit your session limit · resets 1:30am (Europe/Lisbon)". The run waited 30 minutes and continued the ticket, which met the limit again at 22:56. At 23:26 it ended with "daily cap of 8 reached", because every continuation counted as a start. Nothing ran from then until someone restarted it by hand at 01:36, although the limit was over at 01:30.
- Today, in `orchestrator/lib/pipeline.mjs`: `settle` sets a paused ticket to the status `resume` with `notBefore` thirty minutes on; `handle` calls `state.countStart()` for every start, continuations included; `preflight` answers "daily cap of N reached" and the round is "skipped"; `runAll` sleeps `pauseMs` after a round that paused, up to `maxPauses` times, and ends on any round that merged nothing.
- The day is the machine's local date (`today()` in `orchestrator/lib/state.mjs`).
- Asked for by the owner on 2026-12-20: a run that stops on the usage limit or the daily cap should show in mission control and resume by itself when the limit resets. This ticket is the orchestrator's half. A later ticket shows `waiting.json` and a stopped run on the page.
- Do not change `mission-control/public/index.html` in this ticket. Other tickets are changing that file at the same time.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-10`. Do not push.
