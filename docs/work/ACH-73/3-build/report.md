# ACH-73 report
## Changed and why
- A step waiting for a worker is no longer `working`: mission control now asks the worker ledger, not only the log.
  The card shows the next role dimmed with "next". A held seat at "gates passed" means the reviewer's turn.
- Logistics is not counted while all of a run's open tickets wait ("nobody works"). This goes beyond step 1's words.
- A paused ticket with no checkout could read as building. Fixed. One whose checkout is still there also leaves the
  "tickets running" line at once.
- A `context: fork` skill is counted, refused and freed like any helper, and shows as a helper while it runs.
## Sent back three times
- Forked skills: the hook looked only in the current folder, then built a path from the called name. It now lists
  every skill and command in the project root, current folder, added repository, personal folder and plugins, with
  each name it answers to. Of 26 names tried on Claude Code 2.1.212, 7 were missed before, none now. It also says
  yes to `sub:nested`, which 2.1.212 calls unknown; kept for nested folders.
- A researcher with its own lens was not counted: the seat had the file name, the page the display name. Both now
  use the name through one key function; seats with no lens show as on master. Master (ACH-72) is merged in.
- A damaged `installed_plugins.json`, or a folder named `SKILL.md`, makes the hook refuse every skill call.
## Removed or simplified
`waitingSteps` is replaced by `ticketSeats`. The crew sort is one rank table.
## Proof
- After merging master (ACH-75; conflict only in `docs/05-unverified.md`, both sections kept): `sh scripts/gates.sh`:
  `gates: ok`, 908 tests, 0 fail. `drive.mjs all`: 76 flows passed.
- Step 1, `tickets that only wait for a free worker are counted nowhere...`: failed before with `[5, {gates: 4,
  logistics: 1}]` against `[0, {}]`, the trial's numbers; passes now.
- Steps 2 and 3: `gates and checks that really run still count...`, `a step that waits to build is next...`,
  `researchers are told apart...`, `a lens whose file name differs...` (all in `waiting.test.mjs`).
- Step 4: `a skill that runs as an agent of its own...` and `a forked skill is refused under every name...`
  (workers.test), `a skill running as an agent...` (transcript.test). Real program with the real plugin against a
  local stand-in service: total 1 refused; total 2 read 2 workers while it ran, 1 after.
- Pictures (not committed): `.verify-evidence/headcount-*.png`. Paused 0, at work 9, "4 tickets running" stays;
  the old screen showed 9 with all four paused.
- `tools/verify/drive.mjs`: `mutateHome` now creates the folder it writes into, for the `headcount` flow.
## Gate failures
- PR #106: "Example app gates and browser verification" failed. No code changed for it. The job runs only in
  `examples/tiny-notes`, which this branch does not touch. Probably a flake (inferred; the CI log could not be read).
  The same Chrome step failed untouched before (`docs/05-unverified.md`). Here its gates pass 6 of 6. The PR checks
  need another run.
- This try: the suggested wait line was refused (command substitution); the check was requested without it.
## Not verified
- The real service, and a forked skill started by the builder in a real run.
- A forked skill whose file the hook cannot find (built into Claude Code) is not counted; the README says so.
- A forked skill started by a helper is counted in the total but may not show in the header. Real phone or tablet.
