# ACH-67 design

## Found
- Nothing in mission control sampled anything about its machine; `disk.mjs` already gives free space.
- The top strip is the only thing in sight on every view and width (phone included).
- A build = the family of the pid in a project's run lock (`runHolds`), found by `withFamily` in `proc.mjs`. Its tickets = `state.working` entries with that `run` pid.
- The page knows which agents work on which ticket (`S.tickets[].crew`). The details count those, without the automatic
  check and logistics, which the top strip also counts, so the two numbers can differ.
- `ps` and `sysctl` are blocked in the build sandbox; `vm_stat` is not.

## Shapes considered
1. Read on request, cached: no history while no page is open. Fails check 4.
2. A separate service writing a file: another thing to install and keep alive.
3. A timer inside mission control, GET returns the last reading. **Chosen.**

## Shape
- `lib/memory.mjs`: `createProbe()` gives `{level,total,used,swapped,cpu,processes}` from async `sysctl`, `vm_stat`, `ps`.
  `createMemory()` turns a probe result into `{at,level,since,...,builds,programs,rest}` every 8 s and keeps it.
- The sampler and `/api/memory` live on the server's main thread. `probe` is a function, so it is kept out of the data
  sent to the reader and watcher threads. A reading uses `appFolders`, not `listApps`, whose titles cost a `git` run each.
- Sampling starts when the server listens and only when `config.probe` is given, so other tests spawn nothing.
- History: spans `{level,from,to,tickets}` in `<home>/machine-history.json`, 24 h. The view-only copy only reads it.
- Page: its own 5 s fetch (8 + 5 < 15 s), age = server age + time since arrival, a chip in the top strip, a `<dialog>`.
- With the Workers button the one-row strip is full: up to 1400 px the roles take their own row (was 1150), and up to
  1600 px the chip drops the word "Memory".
- Parts: builds, five largest programs, rest = used - those. If resident sizes exceed used, parts are scaled to fit.
- Browser check: `ACHENTIC_MC_MEMORY_FILE` replaces the probe with a JSON file in every flow except `memory-real`.
  The flow context's `setMemory(changes)` rewrites that file (null breaks the reading), `home` is the made-up home,
  `evidence(file, text)` writes under `.verify-evidence/`, and a flow with `.realMemory` gets no made-up file.

## Removed or simplified
`descendants()`, a weaker second copy of `withFamily`, is gone. No sampler or memory view existed to merge with.
## Files
`mission-control/lib/memory.mjs` (new), `lib/data.mjs`, `orchestrator/lib/proc.mjs` (export only), `server.mjs`, `public/index.html`, `README.md`,
`test/memory.test.mjs` (new), `tools/verify/flows.mjs`, `drive.mjs`, `lib/harness.mjs`, `docs/05-unverified.md`.
## Risks
- Resident size leaves out compressed pages, so programs read low and the rest reads high.
- A helper that starts its own process group and then loses its parent is listed as a program, not under its build.
- The CPU cost of `ps` can only be measured outside the sandbox; `memory-real` does it.
