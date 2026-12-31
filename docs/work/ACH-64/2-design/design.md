# ACH-64 design

## Found
- Every agent (builder, verifier, writer, researcher, judge, router) is spawned by `claude()` in `agents.mjs`: one gate covers them all.
- `ACHENTIC_PARALLEL` is read once per run. One place builds in the project's checkout, more use worktrees (`fleetBuild`).
- Ports are per project (50 wide, hashed into 16 ranges, mission control's spare on the last): two projects can collide and a fifth ticket hits the spare.
- Tried: forcing every run into worktrees fails 19 tests, so the one-place path cannot simply go.

## Shapes considered
- A daemon that hands out workers: one more process to keep alive; rejected.
- A file per claim: counting and granting are not atomic; rejected.
- One ledger file under `~/.achentic/workers/`, changed under a lock, holding the numbers separately: chosen.

## Chosen
- `limits.json` (the owner's numbers) and `seats.json` (claims): agents, helpers, waiting steps, waiting starts, tickets with their port block.
- A claim lives while its run or its agent's process group lives, so no kill leaves a number used up.
- Only the run waits, never an agent. Waiting steps come before new tickets; projects take turns by who was served longest ago.
- Helpers: hooks on the Agent tool claim or deny, and release on end; they die with their agent's claim. Workflow tool disallowed.
- `run --all`, or any run once a number is set, gives each ticket its own checkout, so a cap moving between 1 and more mixes nothing.
- Each project keeps its own port base. The ledger hands out blocks from that base and skips any block that another ticket or a run's own port holds.
- What holds waiting tickets is read live; only the account's usage limit is written by the run, to `waiting.json`, when the pause happens.
- One `holding()` function words why a ticket waits, for page and command.

## Removed or simplified
- "Slot index" bookkeeping in `fleetBuild` goes (`nextSlotIndex`): the ledger picks the block.
- The lock in `state.mjs` is reused for the ledger instead of a second one.
- Kept: `run-tickets.sh`'s per-project port ranges, which its tests assert; the ledger skips taken blocks instead.

## Files
- new `orchestrator/lib/workers.mjs`, `orchestrator/lib/helper-hook.mjs`
- `agents.mjs`, `check.mjs`, `pipeline.mjs`, `orchestrator.mjs`, `state.mjs` (lock reused)
- `mission-control/lib/worker.mjs`, `lib/data.mjs`, `public/index.html`, `tools/verify/flows.mjs`
- three READMEs, `docs/05-unverified.md`, tests

## Risks
- Hook behaviour in the installed Claude Code cannot be exercised here (no account access in the sandbox).
- A plain `run` started with nothing set keeps its one place until it ends.
