# Report: nothing a ticket's build can shadow or outlive it

## What changed and why

The earlier attempt on this branch (see git history) built `attemptConfig`/`reapByCwd`/the dual-bind guard
and reached a local PASS+NOTES verdict, but PR #32's "Orchestrator pipeline tests" check failed on Linux CI:
`listenGuarded` bound the explicit `127.0.0.1` loopback socket *before* the real `server.listen(port, host)`.
macOS lets both binds succeed as distinct sockets in that order; Linux refuses a wildcard bind once a more
specific address on the same port is already bound, even by the same process, so the Linux run saw
`EADDRINUSE: address already in use 0.0.0.0:<port>` on the second bind. This is the only change in this
round: `listenGuarded` now probes loopback first (bind-then-close, catching a genuine prior holder before
the main server touches anything), binds the real server on the asked-for host, then calls `claimLoopback`
for real — a failure there is now expected and silently fine, since the probe already proved nothing else
held loopback moments earlier, so a second failure can only be this same call's own wildcard bind covering
it. `loopback-guard.test.mjs`'s first test was reordered to match (listen, then claim, tolerating
`EADDRINUSE` there); its two neighbours test `claimLoopback` directly and needed no change.
`mission-control/README.md`'s one sentence describing the bind order was corrected to match.

What I removed or simplified: nothing in this round; the earlier attempt's subtraction (`attemptConfig`
replacing `treeFor`'s inline port math) stands unchanged. This fix adds one small helper (`probeLoopback`)
and reorders existing calls; no new state.

## How I proved it

`node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs
mission-control/test/*.test.mjs`: 313/313. `sh scripts/gates.sh`: green. Two real end-to-end runs of
`node mission-control/server.mjs` on this Mac (ports 7161/7162, inside this ticket's 7160-7169 range,
outside the orchestrator's own): a second real process against a live wildcard one exits 1 printing the
holder's pid while the first keeps answering 200 on both addresses; a bare TCP socket pre-bound to loopback
makes mission control exit 1 before ever printing its ready line, i.e. it never half-starts. Full run output
and the reasoning for Linux are both in `docs/05-unverified.md` under the 2026-12-21 follow-up entry.

Gate failures and how resolved: none this round.

## What I could not verify

The Linux branch of this exact fix is reasoned from the CI error text and documented Linux bind semantics,
not run on a Linux host here; the next `ubuntu-latest` run of PR #32's checks is the real proof. Everything
else carried over from the earlier attempt (the Linux half of `reapByCwd`, `lsof` exit-code portability)
is unchanged and still rests on the same CI run.
