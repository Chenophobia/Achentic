# ACH-64 report

## Changed, and why
- `orchestrator/lib/workers.mjs`: one ledger under `~/.achentic/workers/` for the numbers, agents, helpers, waiting steps and port blocks, so runs that do not know each other share one total.
- Every agent takes a worker in `claude()`; helpers take one through a plugin hook on the Agent tool, or are refused.
- A run reads the caps each poll (10 s, was 60 s) and stays alive while a number holds tickets. `run --all`, or any numbered run, gives each ticket its own checkout.
- Mission control: Workers page, `/api/limits`, waiting tickets name what holds them. `orchestrator.mjs limits`; `status` shows the numbers.

## Removed or simplified
- `nextSlotIndex` and slot passing (the ledger picks port blocks); the ledger reuses the `state.mjs` lock; one `setPlace` in the page replaces separate view toggles.

## Proof
- `sh scripts/gates.sh`: 770 of 770, `gates: ok`. Browser check `all`: 63 flows passed.
- `orchestrator/test/workers.test.mjs` (steps 2-12) and `mission-control/test/limits.test.mjs` (5, 9, 11-13).
- Switched off in turn, tests failed for: 2 (run ignores numbers), 4 (steps ignore total), 6 (helpers ignore total), 8 (dead claims kept).
- Two stand-in projects, 5 tickets each (at work, of the total):
  `4/4 started · 5/7 raised, after 0.6-7.8 s · 6-7/1 just lowered · 1/1 · 0/0 paused, both runs alive · 2/4 continued · b killed, a merged 5 · 0 claims left`
- Pictures in `.verify-evidence/`: `workers-1440-numbers{,-390x844,-834x1194}.png`, `workers-390-waiting-paused.png`, `workers-1440-waiting-{cap,834x1194}.png`.

## Gate failures and how resolved
- A probe forcing all runs into worktrees failed 19 tests, so a plain unset `run` stays in the checkout. `config.home` is unset in tests (pipeline, `runLine`): use `state.dir`, guard. One shared port base broke `run-tickets.sh` tests: reverted. The `#workers` CSS selector broke two page tests: reordered. My own fixtures were wrong twice: fixed.
- `idea-390` failed once. `renumberIdea` in `drive.mjs` removes the inbox file before writing the ticket (the orchestrator writes first), so a refresh in between sees neither. Widening that gap broke the flow at all widths (404). Older than this ticket; left unedited. Rerun: 63 passed.

## Fixes after the verifier's FAILs
- Step 12: the run's `ACHENTIC_MC_PORT` is claimed in the ledger; a ticket claim lives while its agent, gates or check live.
- Step 5: a cap of 0 now holds the next step and refuses helpers of a ticket under way, and its waiting step holds no other project back. A cap of 1 or more is as before.
- Both had failing tests committed first.

## Not verified
- No real Claude agent ran: that 2.1.212 runs the plugin hooks, honours `deny` and reports a background helper's end is assumed. `claude plugin validate` passes.
- Restart of the machine, real touch devices, a server error shown on the page, two live runs taking turns (the verifier tried this).
- A server that leaves its agent's process group and outlives a killed run has its ports counted as free.
- Left as noted: reused process numbers, the short unclear reason, `null` posted to the API, conflicts with `master`.
- A plain `run` with nothing set keeps its one place. Cap up to 20, total up to 100. `Workflow` is off for agents.
