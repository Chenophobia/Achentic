# ACH-67 design

## Found
- `server.mjs` answers every GET from files; nothing samples in the background. `disk.mjs` already gives free space.
- The top strip is the only thing in sight on every view and width (phone included).
- A build = the descendants of the pid in a project's run lock (`runHolds`). Its tickets = `state.working` entries with that `run` pid.
- The page already knows which agents work on which ticket (`S.tickets[].crew`), so the count matches the top strip.
- `ps` and `sysctl` are blocked in the build sandbox; `vm_stat` is not.

## Shapes considered
1. Read on request, cached: no history while no page is open. Fails check 4.
2. A separate service writing a file: another thing to install and keep alive.
3. A timer inside mission control, GET returns the last reading. **Chosen.**

## Shape
- `lib/memory.mjs`: `createProbe()` gives `{level,total,used,swapped,cpu,processes}` from async `sysctl`, `vm_stat`, `ps`.
  `createMemory()` turns a probe result into `{at,level,since,...,builds,programs,rest}` every 8 s and keeps it.
- A reading must not call anything blocking: it uses `appFolders`, not `listApps`, whose titles cost a `git` run each.
- Sampling starts when the server listens and only when `config.probe` is given, so other tests spawn nothing.
- History: spans `{level,from,to,tickets}` in `<home>/machine-history.json`, 24 h. The view-only copy only reads it.
- Page: its own 5 s fetch (8 + 5 < 15 s), age = server age + time since arrival, a chip in the top strip, a `<dialog>`.
- Parts: builds, five largest programs, rest = used - those. If resident sizes exceed used, parts are scaled to fit.
- Browser check: `ACHENTIC_MC_MEMORY_FILE` replaces the probe with a JSON file in every flow except `memory-real`.

## Removed or simplified
The two `sysctl` calls per reading are one. Otherwise nothing could go: there was no sampler, memory view or
background timer to merge with, and disk and lock reading are reused.

## Files
`mission-control/lib/memory.mjs` (new), `server.mjs`, `public/index.html`, `README.md`, `test/memory.test.mjs` (new),
`tools/verify/flows.mjs`, `drive.mjs`, `lib/harness.mjs`, `docs/05-unverified.md`.

## Risks
- Resident size leaves out compressed pages, so programs read low and the rest reads high.
- The CPU cost of `ps` can only be measured outside the sandbox; `memory-real` does it.
- The top strip is full at 390 px; the chip must fit.
