# Report: nothing a ticket's build can shadow or outlive it

## What changed and why

`proc.mjs`: `portEnv` now also sets `ACHENTIC_MC_PORT`/`ACHENTIC_MC_HOST=127.0.0.1` and a throwaway
`ACHENTIC_HOME`/`CLAUDE_CONFIG_DIR`; new `reapByCwd(dir, log)` SIGTERMs, then SIGKILLs (after 5s) every
process whose cwd is under a directory — `lsof -a -d cwd +D` on macOS, `/proc/*/cwd` on Linux.

`pipeline.mjs`: new `attemptConfig` gives a ticket a port block and two throwaway dirs under
`$ACHENTIC_HOME/<app>/attempt-homes/<id>/`; `treeFor` calls it instead of its own inline port math.
`endAttempt` reaps by cwd and removes the dirs, from `dropTree` (right after `settle`, so "an attempt ends"
and "before the worktree is removed" coincide here) and from `handle`'s `finally`, which previously gave
the single-ticket path no port or isolation — the exact shape of the ACH-24 incident. Removed or simplified:
`treeFor`'s old inline port arithmetic, now the one thing both paths call instead of one having nothing.

`mission-control/server.mjs`: starting on a wildcard host (`0.0.0.0`/`::`) now also binds `127.0.0.1` itself
first, so a second unconfigured copy's own loopback bind gets "address in use" instead of shadowing the live
one; if loopback is already taken at start it prints who holds it and binds nothing.

`agents.mjs`: the shared note to both builder and verifier now also says "never use port 4400, mission
control's own." Both READMEs and `docs/05-unverified.md` get the entry; see the latter for the full writeup.

## How I proved it

`sh scripts/gates.sh`, green. `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs
intake/test/*.test.mjs mission-control/test/*.test.mjs`, 313 of 313. New `proc.test.mjs` and
`loopback-guard.test.mjs` cover done-check steps 1 to 3; each failed against the pre-fix code (missing
exports) before the fix, confirmed by `git stash`-ing the library changes and rerunning. `parallel.test.mjs`
and `orchestrator.test.mjs`, which pin exact ports and cwds a fake builder sees, pass unchanged. Verified by
hand that `lsof -a -d cwd +D <dir> -Fpc` finds a spawned process's cwd and exits 1 when nothing matches.

Gate failures: none. The shared-note rewrite broke `parallel.test.mjs`'s `/only ports 4520 to 4529/` regex;
kept that exact phrase while adding the 4400 line, so no test needed changing.

## What I could not verify

The Linux branch of `reapByCwd` is reasoned, not run — no Linux host here; CI's `ubuntu-latest` gate run is
the real check. Whether an unsandboxed run on the Mac mini stops the ACH-24 incident end to end, as opposed
to each piece working in isolation, and `lsof`'s exit-code-1 behavior, checked on this lsof only.
