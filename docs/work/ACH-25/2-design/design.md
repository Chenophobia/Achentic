# Design: nothing a build starts can shadow or outlive it

## What I found

Every builder/verifier/docs-writer/gates/check run goes through `run(..., { env: portEnv(config) })`.
`portEnv` only ever set `PORT`/`ACHENTIC_PORT`, only when `config.port` was set — which only `treeFor` (the
parallel/worktree path) did. `handle` (the single-ticket path, `ACHENTIC_PARALLEL` unset or 1) runs the
builder/verifier directly in the orchestrator's one checkout with no port and no isolated home, so a builder
that starts `mission-control/server.mjs` by hand inherits the real `process.env` — exactly ACH-24. `server.mjs`
already reads `ACHENTIC_MC_PORT`/`HOST`/`ACHENTIC_HOME`/`CLAUDE_CONFIG_DIR`; nothing set them. It also binds
one socket on the configured host; a process on `0.0.0.0` and one on `127.0.0.1` at the same port can both
succeed, which is how the stray copy shadowed loopback traffic to the live one.

## Shapes considered

1. Give `handle()` a port and throwaway home the way `treeFor` does, both calling one shared piece. Minimal.
2. Unify both paths into one worktree-always flow. Bigger diff, touches unrelated tests, not asked for.
Chose (1): both call one `attemptConfig`, which assigns a port block and two throwaway directories (home,
Claude config) under `state.dir`; `portEnv` turns those into env vars. `endAttempt` removes them and reaps
stray processes by cwd, called from `dropTree` and from `handle`'s `finally`.

Finding processes by cwd: macOS has no `/proc`; `lsof -a -d cwd +D <dir> -Fpc` lists the pids whose cwd is
under a directory, recursively (verified by hand). Linux's `/proc/<pid>/cwd` symlink is the standard way
there (reasoned, not run — no Linux box here); `proc.mjs` branches on `process.platform`.

Files touched: `proc.mjs`, `pipeline.mjs`, `agents.mjs` (role text), `mission-control/server.mjs` (dual
bind guard), both READMEs, `docs/05-unverified.md`, new tests.

## Removed or simplified

`treeFor`'s inline port arithmetic is replaced by the shared `attemptConfig`, so both paths share one idea
of "this ticket's ports and home" instead of one having none.

## Risks

- The Linux cwd-finder, and `lsof` exit code 1 meaning "nothing matched", are reasoned and checked by hand
  on this machine only, not run on Linux; CI's `ubuntu-latest` run of the gates is the real check for both.
- Reaping by cwd under the single checkout could end a process a human cwd'd into that same checkout;
  mirrors the existing worktree behaviour and only runs right after a ticket's own attempt ends.
