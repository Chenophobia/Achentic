# ACH-64 report

## Changed, and why
- `orchestrator/lib/workers.mjs`: one ledger under `~/.achentic/workers/` for the numbers, agents, helpers, waiting steps and port blocks, so runs that do not know each other share one total.
- Every agent takes a worker in `claude()`; helpers take one through a plugin hook on the Agent tool, or are refused. `Workflow` and `SendMessage` are off for agents.
- A run reads the caps each poll (10 s, was 60 s) and stays alive while a number holds tickets. `run --all`, or any numbered run, gives each ticket its own checkout.
- Mission control: Workers page, `/api/limits`, waiting tickets name what holds them. `orchestrator.mjs limits`; `status` shows the numbers.

## Removed or simplified
- `nextSlotIndex` and slot passing (the ledger picks port blocks); the ledger reuses the `state.mjs` lock; one `setPlace` in the page replaces separate view toggles.

## Proof
- `sh scripts/gates.sh`: 833 of 833, `gates: ok`. Browser check `all`: 68 flows passed.
- `orchestrator/test/workers.test.mjs`, `parallel.test.mjs` and `mission-control/test/limits.test.mjs` cover steps 2-13.
- Switched off in turn, tests failed for: 2 (run ignores numbers), 4 (steps ignore total), 6 (helpers ignore total), 8 (dead claims kept).
- Two stand-in projects, 5 tickets each (at work, of the total):
  `4/4 started · 5/7 raised, after 0.6-7.8 s · 6-7/1 just lowered · 1/1 · 0/0 paused, both runs alive · 2/4 continued · b killed, a merged 5 · 0 claims left`
- Pictures in `.verify-evidence/`: `workers-1440-numbers{,-390x844,-834x1194}.png`, `workers-390-waiting-paused.png`, `workers-1440-waiting-{cap,834x1194}.png`.

## Last round (verifier's FAIL, master merged again: ACH-66)
- Step 6: a helper resumed with `SendMessage` was not counted. Now off. With the installed `claude` against a localhost stub, `Workflow` and `SendMessage` are offered without the flags and gone with them.
- Step 14: the tablet "waiting ticket" picture showed the Workers page, because the check pressed the toggle. It uses the logo now, and asserts the ticket is in view. The picture was looked at.
- Both tests failed first. Dropped the `ACH-65.md` ticket file the branch had brought back; fixed spacing slips.
- Merge: a proposed or waiting card shows its hold too.

## Gate failures and how resolved
- Forcing all runs into worktrees broke 19 tests: a plain unset `run` stays in the checkout. Ledger reads bypassed ACH-65's cache: use `kept`. A repeated disk alert: check quietly while short. The Workers button moved the Needs you panel over a link at 1024 wide: hung from the right.
- `idea-390` failed once in an earlier round, from a race in `drive.mjs`'s `renumberIdea`, older than this ticket.

## Not verified
- No agent on the real service ran. Hooks, refusal and release were seen by the verifier on the installed program against a stub.
- Restart of the machine, real touch devices, the usage-limit sentence in a browser (tested through the data only).
- A server that leaves its agent's process group and outlives a killed run has its ports counted as free.
- A plain `run` with nothing set keeps its one place. Cap up to 20, total up to 100.
