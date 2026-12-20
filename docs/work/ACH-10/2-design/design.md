# ACH-10: design

## Found
`settle` sets a paused ticket's `notBefore` to `now + pauseMs`, ignoring any time the limit message
names. `handle`/`handleTogether` call `state.countStart()` for every start, continuations included, so
retrying a limited ticket exhausts `ACHENTIC_DAILY_CAP` before the real limit resets (2026-12-19's
incident, and the daily-cap skip just ends `runAll`'s loop). `state.mjs` calls `new Date()` directly
throughout, so no test can drive a fake wait and a fake "now" together.

## Shapes considered
- Parse the reset time inline in `settle`. Rejected: the zone/offset math deserves its own tested
  module, not another branch in an already-dense function.
- Mock global `Date` in tests instead of injecting a clock. Rejected: no dependency is allowed, and
  that is exactly the "a clock the test controls" the ticket points away from.

## Chosen
New `orchestrator/lib/limits.mjs`: `nextLimitReset(message, nowMs)` returns one minute past the next
occurrence of the named time (its zone, or the machine's), or `undefined` if unparseable or over six
hours off, using only `Intl.DateTimeFormat`. `openState(dir, { now })` takes an injectable clock, used
by every `Date` in `state.mjs`, exposed as `state.now()`. `settle`'s pause branch uses `nextLimitReset
(...) ?? now + pauseMs` for `notBefore`, and names it in the notify text. `handle`/`handleTogether` skip
`countStart()` on a continuation. `runAll` sleeps until the earliest resuming ticket's `notBefore`, and
gains a second wait: a `"skipped"` round while the cap is reached and `queue()` is non-empty waits for
the next local midnight instead of ending. Both branches write `state.writeWaiting({ reason, since,
until, tickets })` first and clear it after; `runAll` also clears it on entry, for a killed prior run.
`ACHENTIC_MAX_PAUSES` still bounds both; the terminal result string names the reason, so the existing
`run:` log line carries it unchanged.

## Files
`lib/limits.mjs`, `test/limits.test.mjs` (new), `lib/state.mjs`, `lib/pipeline.mjs`, `test/unattended.test.mjs`, `README.md`, all under `orchestrator/`.

## Risks
The zone-offset lookup can be off by the DST amount inside the hour a zone's clocks change; not one of
the ticket's named messages. The cap-wait recomputes `capReached`/`queue()` in `runAll` rather than
threading a reason out of `preflight`, to avoid changing `runOnce`'s return value, which a passing test
already pins to the literal `"skipped"`.

## Removed or simplified
`runAll`'s flat `sleep(pauseMs + 1000)` guess goes; it reads the real `notBefore` instead, so `pauseMs`
now means one thing (the fallback), not two.
