# ACH-64 report

## Changed, and why
- `orchestrator/lib/workers.mjs`: one ledger under `~/.achentic/workers/` for the numbers, agents, helpers, waiting steps and port blocks, so runs that do not know each other share one total.
- Every agent takes a worker in `claude()`; helpers take one through a plugin hook on the Agent tool, or are refused.
- A run reads the caps each poll (10 s, was 60 s) and stays alive while a number holds tickets. `run --all`, or any numbered run, gives each ticket its own checkout.
- Mission control: Workers page, `/api/limits`, waiting tickets name what holds them. `orchestrator.mjs limits`; `status` shows the numbers.

## Removed or simplified
- `nextSlotIndex` and slot passing (the ledger picks port blocks); the ledger reuses the `state.mjs` lock; one `setPlace` in the page replaces separate view toggles.

## Proof
- `sh scripts/gates.sh`: 764 of 764, `gates: ok`. Browser check `all`: 63 flows passed; `workers` passed again after its last edit.
- `orchestrator/test/workers.test.mjs` (steps 2-12) and `mission-control/test/limits.test.mjs` (9, 11-13).
- Switched off in turn, tests failed for: 2 (run ignores numbers), 4 (steps ignore total), 6 (helpers ignore total), 8 (dead claims kept).
- Two stand-in projects, 5 tickets each (at work, of the total):
  `4/4 started · 5/7 raised, after 0.6-7.8 s · 6-7/1 just lowered · 1/1 · 0/0 paused, both runs alive · 2/4 continued · b killed, a merged 5 · 0 claims left`
- Pictures in `.verify-evidence/`: `workers-1440-numbers{,-390x844,-834x1194}.png`, `workers-390-waiting-paused.png`, `workers-1440-waiting-{cap,834x1194}.png`.

## Gate failures and how resolved
- Forcing every run into worktrees (a probe) failed 19 tests: kept the in-checkout path for a plain `run` with nothing set.
- Pipeline read `config.home`, which tests do not set: it uses `state.dir`.
- Two `run-tickets.sh` tests failed when I shared one port base: reverted the script.
- The `#workers` CSS selector broke two page tests: reordered the selector.
- My own new tests had a wrong port number and inherited this machine's `ACHENTIC_PARALLEL`: fixed the fixtures.

## Not verified
- No real Claude agent ran: that 2.1.212 runs the plugin hooks, honours `deny` and reports a background helper's end is assumed. `claude plugin validate` passes.
- Restart of the machine, real touch devices, and a server error shown on the page.
- Turns between projects (step 7) are tested on the ledger, not with two live runs competing.

## Fix after the verifier's FAIL (step 12)
- A run's `ACHENTIC_MC_PORT` is now a claim in the ledger (and moves if a ticket holds it); a ticket claim lives while its agent, gates or check lives. `portFor` lost its `spare` argument.
- Tests failed before the fix (7170 for 7180, 7160 given twice), committed first. Now 767 of 767, `gates: ok`, 63 browser flows.
- One gate failure on the way: `runLine` read `config.home`, unset in test configs; guarded.
- Not covered: a server that leaves its agent's process group and outlives a killed run; its ports count as free until the next run of that project ends it.
- Left as noted by the verifier: reused process numbers, the short unclear reason, `null` posted to the API, conflicts with `master`.

## To know
- A plain `run` (no `--all`) with nothing set keeps its one place until the ticket under way ends.
- Highest cap 20, highest total 100. The `Workflow` tool is now off for ticket agents.
