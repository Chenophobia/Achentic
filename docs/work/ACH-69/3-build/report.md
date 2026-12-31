# ACH-69 report

## Changed
- A finished ticket that needs its builder again gives up its merge turn; the others merge meanwhile.
- Only auto-merging passes take a turn. Blocked, paused and `review` results are recorded at once.
- A ticket that waits logs `Waiting for its turn to merge, behind T-n`, then `its turn to merge has come, going on`. Mission control shows the first on the ticket.
- Rounds after a lost turn share one attempt limit. The block message now counts the attempts really used.
- A base that moves while a ticket is checked is merged and checked again.

## Removed or simplified
`pool` and `waiting` became one map; `catchUp` no longer builds; mission control's fixed "lands once…" text is gone.

## Proof
`sh scripts/gates.sh`: `tests 842, pass 842, fail 0`, `gates: ok`.
New tests, named `ticket step N: …` (`parallel`, `ship`, `stop` test files), on the new code `pass 9, fail 0`:
- 1 and 3, 2, 4, 5 and 9, 6 (limit), 6 (stop), 7 (pull requests), 8, 3 (base moves).
On the old code `pass 1, fail 8`; only the stop test passed. Steps 1, 5, 8 and 9 fail there.

Log, first finished ticket clashes, **before** (the stand-in rework timed out waiting for T-3, which could not merge):
```
11.533 T-2 Two: conflicts with main, sent back to the builder
12.523 T-3 Three: attempt 1 · verdict PASS
31.903 T-2 Two: blocked: Builder run failed: timed out
32.716 T-3: merged
```
**After:**
```
20.839 T-2 Two: conflicts with main, sent back to the builder
21.721 T-3 Three: attempt 1 · verdict PASS
22.449 T-3: merged
23.359 T-2 Two: brought up to date with main, checking again
24.025 T-2: merged
```

## Failures on the way
- My tests: log read before it existed, and a missing `existsSync` import. Fixed.
- A mission control test asserted the removed text. It now asserts the real last step.
- Browser check: `workers-1440` failed once on a console 400; `drive.mjs workers` then passed 3 of 3. Cause not found.

## Not verified
- No run with real agents or GitHub. No screenshot of the waiting line on a card; a test reads its data.
- The shared attempt limit lives in memory: after a pause or stop the ticket gets a fresh budget, as before.
- An owner's merge decision could still move the base between the last check and the merge.
