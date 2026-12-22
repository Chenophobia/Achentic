# ACH-36 design

## Found
The Mac mini's run/keep/env/mission-control/keep-running/startup scripts exist only by
hand under `~/.achentic/bin/`; this repo has no copy. `orchestrator/install-launchd.sh`
and `setup/agent-user/install-daemon.sh` already set the plist conventions (sed templates
or heredoc, `plutil -lint`, print `launchctl` commands, never load). `orchestrator.mjs`
has no `node` test-stand-in precedent for a binary named `node` itself (fake-claude.mjs /
fake-gh.mjs stand in for `claude`/`gh`, not for the interpreter running the test). Status
line format (`ID: <status> on <branch> — <detail>`) confirms the keeper's `blocked on` /
`resume on` grep patterns already match live orchestrator output.

Several of the "Known" scripts, as literally given, violate the ticket's own done-check:
`run-tickets.sh` and `keep-tickets-running.sh` hardcode `cd "$HOME/work/Achentic"`;
`run-tickets.sh` always calls macOS-only `getconf DARWIN_USER_TEMP_DIR`; `mission-
control.sh` hardcodes `/opt/homebrew/bin/node`; `startup.sh`/`keep-running.sh` hardcode
`/usr/bin/open`, and the planned `update-running-copy.sh` would need `/usr/bin/nc`. Fixed
all four: derive the repo from `$0`, branch on `uname` for TMPDIR, and resolve `node`/
`open`/`nc` through `PATH` (set explicitly in each LaunchAgent) instead of an absolute
path — both for portability off one Mac and so a test can stand them in on `PATH`.

## Shape chosen
`setup/bin/*.sh`, POSIX sh, one script per step, matching `install-launchd.sh`'s model
(find own path, sed-fill a template for plists). `install-services.sh` reads its four
plists from `setup/bin/launchd/*.plist` templates, writing to `$HOME/Library/LaunchAgents`
(overridable by `DEST`, for tests). `update-running-copy.sh` takes no args — it acts on
the repo it lies in, like `install-launchd.sh`.

Test stand-ins for `docker`/`open`/`launchctl`/`nc` are plain `sh` logging scripts on a
tmp-dir PATH. A stand-in literally named `node` can't itself have a `node` shebang
(PATH lookup would recurse), so it is a 2-line `sh` shim that execs the real node binary
(resolved once, before PATH is modified) against a sibling `.mjs` fake, reusing the
fake-claude.mjs/fake-gh.mjs style for anything stateful (status/retry sequencing).

## Removed or simplified
Nothing in the repo duplicates this: these six Mac-mini scripts never had a checked-in
copy. `orchestrator/install-launchd.sh` stays — it is the generic per-app installer the
crash-course still points newcomers at; only `orchestrator/README.md`'s "Schedule it on
the Mac mini" section is trimmed to point at `setup/SETUP.md`'s new section instead of
repeating install instructions, since that section is now the fuller recipe.

## Files
`setup/bin/{run-tickets,keep-tickets-running,with-env,mission-control,keep-running,
startup,update-running-copy,install-services}.sh`, `setup/bin/launchd/*.plist`,
`setup/bin/keep-running.txt.example`, `orchestrator/test/*.test.mjs` (new), `setup/
SETUP.md`, `template/CLAUDE.md`, `orchestrator/README.md`.

## Risks
Plist/launchctl behavior is unverifiable by real `launchctl` in the sandbox — covered by
stand-ins only, matching the ticket's own constraint. `update-running-copy.sh`'s rollback
path is the one truly dangerous branch (resets a checkout); tested against a scratch repo,
never the real `~/.achentic/Achentic`.
