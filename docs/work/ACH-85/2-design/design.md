# ACH-85 design
## Found
- `tidy.mjs` already removes merged checkouts, branches, stashes, old outputs, dead preview homes and build cache, but only at the start and end of a run.
- It deletes a merged ticket's branch even if it holds commits the merge never took. Nothing deletes agent sessions, Docker images, cancelled work or idle previews.
- All agents start in `agents.mjs` `claude()`. A killed run leaves no session id anywhere.
- A released ticket's content is in `logs/`, `~/.claude`, `orchestrator.log`, `run-<date>.log`, `keeper.log`, `sensor-evidence/`, `checklists/`, `ticket-logs/`, `state.json`; its description is in git history. The logs a run appends to are rewritten in place.

## Shapes considered
1. Hooks that delete at each event (merge, release, cancel). Fast, but a missed or failed delete is never retried.
2. A second clean-up module for release. Two rules about what stays; they drift.
3. **Chosen,** over both: `tidy` stays the one clean-up and derives everything from what is on disk (state, releases.json, git). Events only call it. It is idempotent, so a failure retries at the next call.

## What goes, by ticket stage
| stage | checkout, branches, preview | saved outputs | sessions, log lines, notes |
|---|---|---|---|
| not merged, also stuck | keep | keep | keep |
| merged, waits for release | go | keep | keep |
| merged, release confirmed live | go | go | go |
| merged, project without releases | go | after 7 days (as before) | keep (as before) |
| cancelled from now on | go | go | go |

- "Has releases" = `live.json` has `deploy`. "Confirmed live" = tickets at the commit of a release with status `live`.
- A merged ticket's branch goes only if its tip is proven merged: ancestor of base, of the recorded PR head, or of a merged PR's head (fetched if GitHub added to it). Else it is listed, as is any unmerged branch on GitHub.
- A filed cancel is read where work goes on: it stops the ticket's agents and commands, bars merge and ship, and takes back a merge being checked.
- A sleeping run gives up the lock, so another process may write `state.json`. Taking the lock reads it again if it changed; the run kept its first copy before.
- A run sets `receive.denyDeletes` and `denyNonFastForwards` on the project, so a `git clone` of it cannot delete or rewrite its branches.
- Sessions are deleted only by exact id from Achentic's own records; new runs pass `--session-id` and note it first.
- Images: only those whose revision label is a commit of this repo, older than live, not live/previous, not used by a container. No `-f`.
- Preview in use = `lsof` shows a connection on its port, sampled every 4 s by mission control. `netstat` is blocked in the sandbox.
## Removed or simplified
- Cancel no longer keeps a `stale/` copy. The "version before the live one" rule moved into `versions.mjs`, shared with image clean-up.
- Preview process handling is in `previews.mjs` only. `lines` and `namesIn` live once in `proc.mjs`. `status` no longer measures again.
## Files
orchestrator: lib/{tidy,branches(new),docker(new),previews(new),records(new),versions,release,decisions,ship,pipeline,agents,check,disk,proc,state}.mjs, orchestrator.mjs, tests, README.
mission-control: lib/{preview,data,worker,watcher,transcript}.mjs, server.mjs, public/page.js, test data, README. tools/verify/flows.mjs, docs/05-unverified.md.
## Risks
- Every delete is for good. Any doubt (no proof, gh unreachable, unreadable file, a Docker that answers with an error) keeps and reports. A machine without Docker is left alone, as are images without the revision label and the `stale/` copies of earlier cancels.
