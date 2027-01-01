# ACH-76 report

## Changed and why
- Mission control moves the total of agents with memory, processor and disk; projects divide it in agents, may
  borrow free places, and never add up to more. Saved ticket numbers are fitted in once, and the page says so.
- The Workers page shows given out and working, and + asks who gives one up.
- Found on pickup and fixed: once the total had dropped under the saved numbers, minus, plus and "give one"
  mostly did nothing, because the re-fit undid them. A press now saves what the page shows. The old test had
  accepted this; it was replaced. Trade-off: after such a press the higher numbers do not come back by themselves.

## Removed or simplified
- The total's plus and minus, the separate project maximum of 20, the board's ticket count, the ticket cap once
  a total exists, and in this pickup the wish-adjusting arithmetic in `changed()`.

## Proof
- Done-check lines 1, 2, 3, 5, 6, 7, 9, 10: `orchestrator/test/shares.test.mjs`; 2 (disk) also `workers.test.mjs`;
  4: the `workers` flow and pictures; 8: `limits.test.mjs`; 11: `memory.test.mjs`; 12: `workforce.test.mjs`.
- This round: 44 tests (shares, workers, limits) and 42 (workforce, memory, lock holders) pass; `drive.mjs all` 76 of 76.
- The new press test failed before the fix. Pictures: `before-*.png`, `after-*.png`. Total over time: `total-log.txt`.

## Merge of master (ACH-78)
- Conflicts in `agents.mjs`, `worker.mjs` and `05-unverified.md`: both sides kept. ACH-76 had changed no prompt or
  agent setting, so nothing moved into a role file. Tickets other than ACH-76 are as on master.
- After it: shares, workers, billed-models, effort, mission-control limits, workforce, memory, lock holders, agents,
  arena, docs and orchestrator tests pass; `drive.mjs all` 76 of 76. One effort test (role file history) failed
  only while the merge was uncommitted and passes after the commit.

## Merge of master (ACH-77, the new look)
- The old page is gone. The corrected numbers moved to Settings (`public/page.js`); the "Workers page" above is that
  section now. No new CSS classes, so `page.css` is unchanged. `/#/workers` still leads there.
- The `workers` flow keeps this ticket's assertions with the new navigation. 139 covering tests pass; `drive.mjs all` 41 of 41.
- `before-*.png` show the old Workers page (2.9.0); `after-*.png` show Settings in the new look.

## Gate failures
- The first try timed out. In this round no test failed after the fix. I did not run all tests or `scripts/gates.sh`,
  as told; `waits.test.mjs` and `stop.test.mjs` (named by the watcher) were not run by me.

## Not verified
- `total-log.txt` is a replay with made-up readings, not the real run with real agents the ticket asks for.
- The total on this machine's real readings, and whether Claude sends `utilization` to background runs and on
  which scale. Until it does, plan use reads "not known".
- With fewer places than projects, giving one project a second place hands a place to a waiting project instead.
- `/api/limits` gives machine and plan, but no page shows them yet; no done-check line asks for it.
- In the check's made-up data the header count and the Workers page's "working" differ (seeded separately).
