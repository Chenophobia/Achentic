# ACH-36 build report

## What changed
`setup/bin/` now ships the owner's six Mac-mini scripts plus two new ones, so a fresh
clone on another machine gets the same unattended-run behaviour without copying anything
by hand: `run-tickets.sh`, `keep-tickets-running.sh`, `with-env.sh`, `mission-control.sh`,
`keep-running.sh`, `startup.sh` (the originals, fixed to find their own repo from `$0`
and resolve `node`/`open`/`nc` through `PATH` instead of a hardcoded machine path),
`update-running-copy.sh` (the one piece still needed from the old publishing script),
and `install-services.sh` with four plist templates under `setup/bin/launchd/`.
`template/CLAUDE.md` gained "The owner's standing rules" and a line in its Code section.
`setup/SETUP.md` gained "Keeping a project running"; `orchestrator/README.md`'s
"Schedule it on the Mac mini" now points there instead of repeating install steps.

## Removed or simplified
Nothing existing was duplicated — these scripts never had a checked-in copy. The only
simplification was trimming `orchestrator/README.md`'s scheduling section to a pointer
plus the fallback case, instead of restating what SETUP.md now says in full.

## How I proved it
Read every new script and both test-harness files in full myself (not just the
subagents' self-reports). Ran `sh -n` on all eight new scripts. Ran the full
`sh scripts/gates.sh`: 371 tests, 0 failures, no-comments check clean. Independently
re-read `run-tickets.sh`'s and `keep-tickets-running.sh`'s test files end to end and
confirmed the assertions actually bind to real behaviour (exact argv, exact cwd, an
explicit env allowlist with shell-added keys named and everything else asserted absent,
determinism and override checks) rather than smoke-passing. `update-running-copy.sh`'s
test drives two real git repositories through real fetches and a real fast-forward
merge, not mocked git. `install-services.sh`'s test runs real `plutil -lint` against
each rendered plist on this machine.

## Gate failures and how they were resolved
None — the three parallel builders' drafts (which I wrote and handed them, incorporating
the path- and PATH-resolution fixes up front) passed gates on the first full run after
integration.

## What I could not verify
No real `launchctl`, `docker`, or `open` ran against this machine's actual LaunchAgents
or Docker Desktop — the sandbox forbids it and the ticket says so is expected; every
script is covered only by stand-ins recording and replaying calls. A manual end-to-end
run of `install-services.sh` against this machine's real `~/Library/LaunchAgents`
(beyond its automated test, which uses a scratch `HOME`/`DEST`) hit a write-outside-
repo permission prompt with nobody watching to approve it, so I relied on the automated
suite's use of real `plutil -lint` instead of a second manual pass. Building several
tickets at once with a real Claude agent (not the fake `node` stand-in) on another
machine is unverified, as the orchestrator's own README already notes for parallel
builds generally.

## Playbook
Feature: traced the subsystem, designed the shape and the two required portability
fixes up front, fanned out three independent file groups to subagents with near-final
script content so review stayed separated from drafting, then integrated, verified by
direct reading plus a full gate run, and wrote this report.
