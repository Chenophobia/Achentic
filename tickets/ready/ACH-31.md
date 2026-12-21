# Builders keep their own Claude sign-in, and the cleanup after an attempt ends only what the attempt left behind

## Goal
ACH-25 (merged on 2026-12-21, pull request #32) went too far in two places. Both come from its ticket's wording, and the tests could see neither, because they use a stand-in agent.
1. `portEnv` in `orchestrator/lib/proc.mjs` sets `CLAUDE_CONFIG_DIR` to an empty folder made for the attempt, and the same environment is handed to the real `claude` that builds, verifies and writes the documents (`claude()` in `orchestrator/lib/agents.mjs`). Tried on this machine on 2026-12-21: `claude -p` with an empty `CLAUDE_CONFIG_DIR` answers "Not logged in · Please run /login". With that code at work every ticket of every project would fail at its first step. Lost with that folder as well: the plugins and settings the builder's prompt relies on, the session a later attempt resumes, and the session records mission control's Live view reads. The running copy is being held on the commit before ACH-25 until this ticket is merged.
2. `handle`, the path that runs one ticket at a time in the repository itself, calls `endAttempt` with the repository, so `reapByCwd` ends every process whose working directory is inside the project's clone: another session's git command, a person's shell, a preview. Ending everything in a folder is right only for a worktree, which belongs to one ticket.

## Done-check (must be able to pass or fail)
1. No process the orchestrator starts gets a `CLAUDE_CONFIG_DIR` other than the orchestrator's own. `portEnv` no longer sets it, and `attemptClaudeHome` and its folder are gone. A test: with `CLAUDE_CONFIG_DIR` set in the orchestrator's environment the same value reaches the agent; with it unset the agent's environment has none.
2. The agent still gets `ACHENTIC_MC_PORT` inside its own port range, `ACHENTIC_MC_HOST=127.0.0.1` and a throwaway `ACHENTIC_HOME`. Mission control started in that environment with no arguments still does not listen on 4400 and still lists no project of the real home; the existing test for that stays, without the Claude folder. That such a server would read the real session records, and only read them, is said in the README.
3. One pipeline test goes the whole way from a run to the agent: the stand-in agent writes down the `CLAUDE_CONFIG_DIR`, `ACHENTIC_HOME`, `ACHENTIC_MC_PORT` and `ACHENTIC_MC_HOST` it was started with, in the worktree path and in the one-at-a-time path, and the test asserts all four. A later change anywhere between the run and the agent is then caught.
4. Cleanup in the one-at-a-time path, where the attempt works in the repository itself: when the attempt ends, a process is ended only if its working directory is inside the repository, it was not there when the attempt started, and its parent is process 1 (it was left behind, nobody is waiting for it). In the worktree path nothing changes: everything inside the worktree is ended. Tests: a process that was in the repository before the attempt survives; a process started during the attempt whose parent is alive survives; a detached process started during the attempt is ended; the log line names what was ended.
5. `orchestrator/README.md` says what the orchestrator adds to or changes in the environment of a ticket's processes, as a short list with the reason for each. ACH-25's entry in `docs/05-unverified.md` is corrected with what was seen, and a new entry says that no test here starts the real `claude`: its sign-in is proved only by the try on 2026-12-21 and by the first real run after this merge.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- Each new test failing without the change.
- The project's own check after the build, green.
- In the report: the list of done-check 5, and anything that was only reasoned about. GitHub's checks run on Linux, so say how you know the process tests hold there.

## Known
- `portEnv` is used for the agent, the gates, the project's check and the documentation check.
- `attemptConfig`, `endAttempt`, `handle` and the worktree path are in `orchestrator/lib/pipeline.mjs`; `reapByCwd` with its macOS (`lsof`) and Linux (`/proc`) halves is in `orchestrator/lib/proc.mjs`.
- Do not start `claude` in a test, and do not start mission control yourself.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-31`. Do not push.
