# ACH-69 report
## Changed
- A finished ticket that needs its builder again gives up its merge turn; the others merge meanwhile.
- Only auto-merging passes take a turn. Blocked, paused and `review` results are recorded at once.
- A ticket that waits logs `Waiting for its turn to merge, behind T-n`, then `its turn to merge has come, going on`. Mission control shows the first on the ticket.
- Rounds after a lost turn share one attempt limit. The block message now counts the attempts really used.
- A base that moves while a ticket is checked is merged and checked again.
- After review: the owner's merge, send back and reject, and the inbox, wrote to main during another ticket's merge check. An undone check took their commits with it, and an owner's merge was lost but recorded as merged. They now wait until no merge holds the turn, and an owner's merge takes it.
## Removed or simplified
`pool` and `waiting` became one map; `catchUp` no longer builds; mission control's fixed "lands once…" text is gone.
## Proof
`sh scripts/gates.sh`: `tests 847, pass 847, fail 0`, `gates: ok`.
New tests, named `ticket step N: …` (`parallel`, `ship`, `stop` test files), on the new code `pass 9, fail 0`:
- 1 and 3, 2, 4, 5 and 9, 6 (limit), 6 (stop), 7 (pull requests), 8, 3 (base moves).
On the old code `pass 1, fail 8`; only the stop test passed. Steps 1, 5, 8 and 9 fail there.

Log, first finished ticket clashes, before and after:
```
before  T-2 conflicts, sent back > T-3 verdict PASS > T-2 blocked: timed out > T-3 merged
after   T-2 conflicts, sent back > T-3 verdict PASS > T-3 merged > T-2 up to date, checked > T-2 merged
```
Review fix: the three owner tests failed before it; the two-tickets overlap test fails (`start start end end`) with the waiting removed.
## Failures on the way
- My first review fix let the fill routine finish without yielding, so it never ran again; four tests failed. Fixed.
- My tests: log read before it existed, and a missing `existsSync` import. Fixed.
- A mission control test asserted the removed text. It now asserts the real last step.
- Browser check: `workers` flows failed now and then on a console 400. Cause: `GET /api/limits` read a half-written file ("Unexpected end of JSON input"), rewritten in place by every run (`orchestrator.json`) and by the check's `mutateHome`. Both now write beside and rename. Over HTTP, 896 of 3000 requests answered 400 in place, 0 renamed. A new test fails without the product half.
## Not verified
- No run with real agents or GitHub. No screenshot of the waiting line on a card; a test reads its data.
- The shared attempt limit lives in memory: after a pause or stop the ticket gets a fresh budget, as before.
- Owner decisions during a merge with pull requests: same code, no test of its own.
- A ticket that starts, or a sent-back builder that merges main, during a merge check can pick up a merge that is then undone. It is still checked before it lands; starting tickets did this before too.
