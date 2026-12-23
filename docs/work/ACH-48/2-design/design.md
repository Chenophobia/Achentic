# ACH-48 design

## Found
- Every Claude program starts in `claude()` (`orchestrator/lib/agents.mjs`) with env `portEnv(config)`.
- Three `record` functions (pipeline, arena, docs) each copy the same result fields into `runs.jsonl`.
- The output's `modelUsage` is dropped by `parse`. The page prints `run.model`, the asked name.
- Crew reads `run.model` for a finished run, transcript model names for a working one or a helper.
- The machine's settings file is `~/.achentic/env`; the launcher sources it before the orchestrator.
- The continued builder has no run row of its own; in the crew list it shares the builder's session.

## Shapes considered
1. Record words ("Sonnet 5.6") at write time. Rejected: the record must hold exact names (item 1).
2. Turn transcript names into words in `transcript.mjs`. Rejected: an existing test asserts raw names.
3. A words function in the page script. Rejected: not testable with `node --test`, and status needs it too.
4. Chosen: records keep raw `models`, biggest cost first. One module, `orchestrator/lib/models.mjs`, holds
   the two default names, `modelsOf`, the words function and the output-file path. Mission control and
   status turn names into words when they read. The default env is `{ ...DEFAULTS, ...portEnv() }` in
   `claude()`, so a variable the machine sets wins, one by one.

## Removed or simplified
- The three copies of the result fields become one `measured(result)`.
- The raw `models` line in the page's run row goes: the row's header now says it in words.
- `data.mjs` built the saved-output path twice; both use `outputFile`.

## Files
`orchestrator/lib/{models (new),agents,arena,docs,pipeline}.mjs`, `orchestrator/orchestrator.mjs` (status),
`mission-control/lib/{data,crew}.mjs`, `mission-control/public/index.html`, `setup/status.sh`,
`setup/SETUP.md`, `mission-control/test/support/demo-home.mjs`, `tools/verify/flows.mjs`, tests,
`docs/05-unverified.md`.

## Risks
- "Helpers" means every model after the costliest. A helper that cost more than its builder would be
  named first. The ticket asks for cost order.
- An old record reads the output file by role and attempt; a later retry may have overwritten it.
- A longer model text may not fit the crew row on a phone; the browser check decides.
