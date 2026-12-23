# Nothing a ticket's build starts can take over the live mission control or outlive the build

## Goal
On 2026-12-21 the builder of ACH-24 started `node mission-control/server.mjs` in its worktree to look at the page. With no settings that server took `127.0.0.1:4400`, the live mission control's port, and read the live `~/.achentic`. The live one listens on `0.0.0.0:4400`, so every request over loopback, the Tailscale address included, went to the builder's copy from then on: for 35 minutes the owner was served an unfinished page, and when the worktree was removed the page answered `400 ENOENT`. The process had detached itself and survived the end of the build. This must not be possible again, by three independent means.

## Done-check (must be able to pass or fail)
1. Environment. Every process the orchestrator starts for a ticket (builder, documentation writer, verifier, gates, the check) gets `ACHENTIC_MC_PORT` set to a port inside that ticket's own port range and `ACHENTIC_MC_HOST=127.0.0.1`, and `ACHENTIC_HOME` and `CLAUDE_CONFIG_DIR` set to throwaway folders that are made for the attempt outside the repository and removed with it, unless the process is the orchestrator's own check, which sets its own. A test starts mission control with no arguments in that environment and shows that it does not listen on 4400 and lists no project of the real home. The orchestrator itself keeps its own home.
2. No leftovers. When an attempt ends, however it ends, and again before a ticket's worktree is removed, the orchestrator ends every process whose working directory is inside that worktree: first SIGTERM, after five seconds SIGKILL, with one log line that names what it ended. A test starts a process that detaches itself (its own session, parent gone) inside a temporary worktree and shows that it is gone afterwards, and that a process outside the worktree is left alone.
3. The live port cannot be shadowed. When mission control is started on `0.0.0.0` (or `::`), it also listens on `127.0.0.1` at the same port, so a second process that asks for `127.0.0.1:<port>` gets "address in use". A test shows both: the second bind fails, and the first server still answers on loopback. If the loopback address is already taken at start, mission control exits with one line that says which process holds it, and does not start half.
4. Roles. The builder's and the verifier's role texts say: start a server only on the ports you were given, stop everything you start, and never use port 4400.
5. `orchestrator/README.md` and `mission-control/README.md` say in a few lines what protects the live page, and `docs/05-unverified.md` gets the entry for what happened.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests for steps 1 to 3, each failing without the change.
- The project's own check after the build, green.
- In the report: anything that was only reasoned about, in particular how processes are found by working directory on macOS and whether that also works on Linux.

## Known
- `orchestrator/lib/proc.mjs` `portEnv` hands the orchestrator's whole environment to what it starts and adds `PORT` and `ACHENTIC_PORT`.
- `tools/verify/lib/harness.mjs` already sets its own port, home and host for the servers it starts.
- The launcher on this Mac mini now exports `ACHENTIC_MC_PORT` for a run as a stopgap. Step 1 must not depend on it.
- The LaunchAgent's start script waits while anything answers on `127.0.0.1:4400` before it starts mission control, so a stray server on that port also stops the live one from coming back after a restart.
- Do not start mission control yourself while you build this. Use the tests.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-25`. Do not push.
