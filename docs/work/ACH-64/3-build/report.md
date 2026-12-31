# ACH-64 report

## Changed, and why
- `orchestrator/lib/workers.mjs`: one ledger under `~/.achentic/workers/` for the numbers, agents, helpers, waiting steps and port blocks, so runs that do not know each other share one total.
- Every agent takes a worker in `claude()`; helpers take one through a plugin hook on the Agent tool, or are refused.
- A run reads the caps each poll (10 s, was 60 s) and stays alive while a number holds tickets. `run --all`, or any numbered run, gives each ticket its own checkout.
- Mission control: Workers page, `/api/limits`, waiting tickets name what holds them. `orchestrator.mjs limits`; `status` shows the numbers.

## Removed or simplified
- `nextSlotIndex` and slot passing (the ledger picks port blocks); the ledger reuses the `state.mjs` lock; one `setPlace` in the page replaces separate view toggles.

## Proof
- `sh scripts/gates.sh`: 818 of 818, `gates: ok`. Browser check `all`: 65 flows passed.
- `orchestrator/test/workers.test.mjs`, `parallel.test.mjs` and `mission-control/test/limits.test.mjs` cover steps 2-13.
- Switched off in turn, tests failed for: 2 (run ignores numbers), 4 (steps ignore total), 6 (helpers ignore total), 8 (dead claims kept).
- Two stand-in projects, 5 tickets each (at work, of the total):
  `4/4 started · 5/7 raised, after 0.6-7.8 s · 6-7/1 just lowered · 1/1 · 0/0 paused, both runs alive · 2/4 continued · b killed, a merged 5 · 0 claims left`
- Pictures in `.verify-evidence/`: `workers-1440-numbers{,-390x844,-834x1194}.png`, `workers-390-waiting-paused.png`, `workers-1440-waiting-{cap,834x1194}.png`.

## Last round (master merged: ACH-62, 63, 65)
- Merge: routes moved to `lib/worker.mjs`; Workers is a third place under `showBoard`/`toggle`; the wait checker takes a worker and gives up its wait when stopped; a card shows its hold and its waits.
- Step 9: the run writes the usage limit when the pause happens and removes it when the round ends; the ticket adds the time it continues. A disk shortage no longer sticks for the round. The daily limit was already read live.
- `null` to `/api/limits` gets a plain sentence. Design note corrected on ports.
- Tests for step 9, the disk and `null` failed first.
- Gate failures: ledger reads bypassed ACH-65's cache (now `kept`); rechecking the disk repeated its alert (now quiet while still short). Browser: the Workers button moved the Needs you panel over a Preview link at 1024 wide; it hangs from the right edge again.
- Earlier: `idea-390` failed once from a race in `drive.mjs`'s `renumberIdea`, older than this ticket, left unedited.

## Not verified
- No real Claude agent ran: that 2.1.212 runs the plugin hooks, honours `deny` and reports a background helper's end is assumed.
- Restart of the machine, real touch devices, the usage-limit sentence in a browser (tested through the data only).
- A server that leaves its agent's process group and outlives a killed run has its ports counted as free.
- A plain `run` with nothing set keeps its one place. Cap up to 20, total up to 100. `Workflow` is off for agents.
