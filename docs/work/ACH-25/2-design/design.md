# Design: nothing a build starts can shadow or outlive it

## What I found

Earlier on this branch: `handle` (the single-ticket path) ran builders/verifiers with no port or throwaway
home at all — the exact ACH-24 gap — while `treeFor` did its own inline port math. `mission-control/server.mjs`
bound a wildcard host and a separate `127.0.0.1` clone, which is how a stray copy could shadow loopback traffic.
That work landed and passed locally (`docs/work/ACH-25/4-test/verdict.md`: PASS+NOTES), but PR #32's Linux CI
check then failed on `loopback-guard.test.mjs`'s first test: `listenGuarded` bound loopback *before* the
wildcard `server.listen`. macOS allows both binds as distinct sockets in either order; Linux refuses a
wildcard bind once a more specific address on the same port is already bound, with no exception for the same
process — so the second `listen` in that order gets `EADDRINUSE` only on Linux.

## Shapes considered

1. `if (process.platform === "linux") skip the explicit claim` — decides by the system's name, forbidden.
2. Probe who answers `127.0.0.1:<port>` by HTTP after a failed claim — works, but a genuine second
   mission-control instance could look identical, and it needs a live round trip to decide.
3. Chosen: reorder. A throwaway probe binds `127.0.0.1:<port>` and closes it immediately, catching a real
   prior holder before the main server touches anything, so a conflict still ends without starting half.
   Then the real `server.listen(port, host)` runs, then `claimLoopback` for real; if that now fails, the
   probe already proved loopback was free a moment earlier, so the cause can only be this same call's own
   wildcard bind covering it — decided by what happened, not by the platform name.

## Removed or simplified

Nothing removed; `attemptConfig`/`endAttempt`/`reapByCwd` from the earlier attempt are untouched. This fix
only reorders `listenGuarded` and adds one small `probeLoopback` helper; no new state to track.

Files touched: `mission-control/server.mjs` (`listenGuarded`, new `probeLoopback`),
`mission-control/test/loopback-guard.test.mjs` (test 40's bind order), `mission-control/README.md`
(the order sentence), `docs/05-unverified.md`.

## Risks

- The Linux "wildcard bind refused while a more specific bind on the same port exists" rule is reasoned from
  the CI error message and Linux's bind semantics, not run on Linux here; the next `ubuntu-latest` run is
  the real check.
- The probe-then-close-then-bind has a race window between closing the probe and the real claim; negligibly
  small, no narrower than the window the original code already had.
