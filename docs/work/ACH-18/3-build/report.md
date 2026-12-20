# Report: the publish tests pass on a machine that has no git identity

## What changed and why

`orchestrator/test/publish.test.mjs`:
- `git()` now passes env on every call that forces `GIT_CONFIG_GLOBAL=/dev/null`,
  `GIT_CONFIG_NOSYSTEM=1`, and `user.useConfigOnly=true` (via `GIT_CONFIG_COUNT`/`KEY_0`/
  `VALUE_0`), so the test hides the machine's real identity itself, not only when the
  invoker sets variables by hand.
- `clone()` now sets `user.name`/`user.email` on the repo it creates, the same two lines
  every other `orchestrator/test/*.test.mjs` file already uses on every repo it makes.

`useConfigOnly` was needed because `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_CONFIG_NOSYSTEM=1`
alone do not stop git's name/email autodetection from the OS account (`ident.c`), which is
independent of config files. On this machine that fallback resolves to a real name, so the
ticket's literal done-check command passed 10/10 even before the fix — it would have proven
nothing. Adding `useConfigOnly=true` disables that fallback so a repo with no explicit
identity fails the same way here as on a CI runner with no account name.

## Removed or simplified

Nothing removed: the bug was two missing lines, mirrored from the existing convention. No
other simplification opportunity in the touched functions.

## How I proved it

1. `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 node --test orchestrator/test/publish.test.mjs` — 10/10 pass.
2. `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 node --test orchestrator/test/*.test.mjs` — 116/116 pass (see "what I could not verify" below for the literal directory form).
3. Plain `node --test orchestrator/test/publish.test.mjs`, no variables set by hand:
   passes (10/10) with the fix. Removed the two lines from `clone()` again: the same five
   tests named in the ticket fail, each with "Author identity unknown … fatal: empty ident
   name" / "no email was given and auto-detection is disabled". Restored the lines: 10/10
   again.
4. `sh scripts/gates.sh`: `gates: ok`, 196/196 tests pass.

## Gate failures and how I resolved them

None. `scripts/gates.sh` was green on the first run after the change.

## What I could not verify

- The ticket's step 2 command is literally `node --test orchestrator/test/`. On this Node
  (v24.24.0) that form fails with `MODULE_NOT_FOUND` regardless of this change — reproduced
  on `master` before touching anything. `scripts/gates.sh` and this repo's own
  `node --test orchestrator/test/*.test.mjs ...` (CLAUDE.md's documented command) both run
  the same files and pass; I did not change gate or CI configuration to chase the directory
  form, per the ticket's constraints.
- Did not check a machine whose OS account has no real name at all (true CI conditions);
  relied on the `useConfigOnly` probe reasoning above and the plain-run regression test
  (point 3) to stand in for that.
