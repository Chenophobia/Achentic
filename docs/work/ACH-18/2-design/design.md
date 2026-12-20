# Design: the publish tests pass on a machine that has no git identity

## What I found

`setup()` in `orchestrator/test/publish.test.mjs` gives its repo `user.name`/`user.email`,
but `clone()` makes a second repo ("elsewhere", or `work-<subject>` in `squashMerge`) with
none. Every other `orchestrator/test/*.test.mjs` file sets identity on every repo it makes;
`publish.test.mjs` is the only one with a `clone()` helper, and the only one that misses a repo.

Reproducing the ticket's exact done-check command (`GIT_CONFIG_GLOBAL=/dev/null
GIT_CONFIG_NOSYSTEM=1 node --test ...`) on this machine still passes 10/10, unchanged. Git's
identity fallback (`ident.c`) reads the account's real name from the OS user database
independently of config files, so hiding global/system config alone does not remove identity
here — this machine's account has a real name set, so autodetection quietly succeeds. Probed
directly: committing in a config-less repo with those two variables set still produces an
author line. Adding `user.useConfigOnly=true` (via `GIT_CONFIG_COUNT`/`KEY_0`/`VALUE_0` env
vars, so no fixture file is needed) disables that fallback and reliably fails with "Author
identity unknown", on this machine and in principle on any.

## Shapes considered

1. Only fix `clone()` to set identity, leave the done-check's shell-set env vars as the sole
   guard. Rejected: as shown above, `/dev/null` + `NOSYSTEM` do not hide identity on a machine
   with a real account name, so the done-check would pass even with the bug still present —
   the exact failure mode the ticket is about.
2. Fix `clone()` and also make the test's own `git()` helper force
   `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_CONFIG_NOSYSTEM=1`, and `user.useConfigOnly=true` on
   every git call it makes, regardless of what the invoking shell sets. Chosen: the test
   becomes self-contained — a plain `node --test orchestrator/test/publish.test.mjs`, no
   variables by hand, now proves the same thing the ticket's done-check does, on any machine.

## Files touched

- `orchestrator/test/publish.test.mjs`: `git()` helper forces identity-hiding env on every
  call; `clone()` sets `user.name`/`user.email` on the repo it creates, matching the
  convention in every other `orchestrator/test/*.test.mjs` file.

## Risks

- Forcing `user.useConfigOnly=true` could mask a legitimate OS-level credential/config need;
  none of these tests touch real credentials or a real remote, so none apply here.

## Removed or simplified

Nothing to remove: the bug is a missing two-line call, not surplus code. No simplification
opportunity in the touched functions beyond the fix itself.
