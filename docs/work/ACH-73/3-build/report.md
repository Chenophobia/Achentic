# ACH-73 report
## Changed and why
- A step waiting for a worker is no longer `working`: mission control now asks the worker ledger, not only the log.
  The card shows the next role dimmed with "next". A held seat at "gates passed" means the reviewer's turn, which
  is why "Auto check" counted waiting reviews.
- Logistics is not counted while all of a run's open tickets wait ("nobody works"). This goes beyond step 1's words.
- A paused ticket with no checkout could read as building (the "last started" fallback). Fixed.
- A `context: fork` skill is counted, refused and freed like any helper, and shows as a helper while it runs.
## Sent back twice: forked skills escaped the total
- First: it looked only in the agent's current folder. It now also looks in `CLAUDE_PROJECT_DIR` and the added
  repository, and reads `context: fork # comment`.
- Then: it built a path from the called name. Claude Code 2.1.212 also accepts `name:` and `sub:command`. It now
  lists every skill and command with the names each answers to. Compared with the real program over 26 names:
  7 were missed before, none now. It says yes to `sub:nested`, which 2.1.212 calls unknown; kept for nested folders.
- Paused tickets whose checkouts are still there (between pausing and checkout removal) leave the "tickets running"
  line too; before, they stayed in it for that moment.
## Removed or simplified
`waitingSteps` is replaced by `ticketSeats`. The crew sort is one rank table.
## Proof
- `sh scripts/gates.sh`: `gates: ok`, 882 tests, 0 fail. `drive.mjs all`: 73 flows passed.
- Step 1, `tickets that only wait for a free worker are counted nowhere...`: failed before with `[5, {gates: 4,
  logistics: 1}]` against `[0, {}]`, the trial's numbers; passes now.
- Steps 2 and 3: `gates and checks that really run still count...`, `a step that waits to build is next...`,
  `researchers are told apart...` (all in `mission-control/test/waiting.test.mjs`).
- Step 4: `a skill that runs as an agent of its own is a helper...` (workers.test), `a skill running as an agent...`
  (transcript.test). Also Claude Code 2.1.212 with the real plugin against a local stand-in service: total 1 refused
  the skill with the helper's words; total 2 read 2 workers while it ran, 1 after.
- Pictures (not committed): `.verify-evidence/headcount-{1440,1100,390}-{before,paused,working}.png`
  ("before" is the old screen: 9 working with all four paused). After: paused 0, at work 9, "4 tickets running"
  unchanged.
- `tools/verify/drive.mjs`: `mutateHome` now creates the folder it writes into, for the new `headcount` flow.
## Gate failures
None. My first new flow failed on the missing `workers` folder (above). One test expectation of mine left out the
finished "Gates" entry.
## Not verified
- The real service, and a forked skill started by the builder in a real run.
- A forked skill whose file the hook cannot find (built into Claude Code) is not counted; the README says so.
- A forked skill started by a helper is counted in the total but may not show in the header. Real phone or tablet.
