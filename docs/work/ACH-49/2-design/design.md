# ACH-49 design
## Found
- Merges reach the watcher through `checkMerged` and `createVersions`, stuck tickets through `checkBlocked` (orchestrator/lib/alerts.mjs).
- The first try's "helpers queue on one lock" did not hold. `lock()` made the folder first and wrote the process number second, so a second process took it for abandoned. Removing a dead holder's lock and `unlock()` had the same gap. The run, the publisher and mission control's errands take this lock too.
- "No new spawn, lock, log" was untrue: the watcher and mission control each start a detached `helpers.mjs`, and there is a new `helpers.log` and a `helpers/lock`.
## Shapes considered for the lock
1. Wait a moment before calling a numberless lock abandoned: still a race, only rarer.
2. A second lock around stale removal: its own holder can die, so the same problem again.
3. Chosen, all in state.mjs, so every taker gets it: prepare `lock.<pid>/` with `pid` (and `errand`) and rename it to `lock`, which fails when a lock is there. A dead lock is removed by one process only, the one that renames its `pid` to `claim-<pid>`; it then reads the number and gives the file back if it is alive. `unlock` renames the folder away before deleting it.
## Chosen data
- A helper is its file: slug, name, description, model, wakes; `web` only when a web tool is on in the file.
- Under <home>/helpers/: apply/, synced.json, answers/<slug>.jsonl, spend.json (reserved before a run, corrected after), helpers.log.
- Watcher: `seen.woke` {eventKey: true}. A project's first pass records `project:<app>`; the tickets it holds then are not reported as filed.
- Daily limit: the environment, else `~/.achentic/env`.
- Scrubbing adds: router names, percent-encoded text (decoded, then judged by the same rules), bare names of tailnet hosts and hyphenated or numbered `.local` hosts seen anywhere, `ACHENTIC_PRIVATE_NAMES`, and short or numeric values of secret-named settings as whole words.
## Found by the verifier, and the shape chosen
- Rules ran one after another, so blanking `discord.com` from the settings left a second webhook on that host unrecognised.
- Patterns first, values second: rejected, it mirrors the leak (a password holding an e-mail keeps its end).
- Chosen: every rule marks spans on the same text and the union is cut once; a second pass catches what the cut exposes (a home path behind a host). Spans inside a public repository's address are kept.
## The second verdict: the premise behind every fix was wrong
- Premise: a private thing is spelled as the settings file or a pattern has it, host in front, clear edges. A table of things times ways to write them got 50 of 77 through.
- Now: settings webhooks are split into path and token, machine and listed names match inside words, `\/` is decoded like `%2F`, values match in any case, and two quadratic patterns are bounded (43 s to under 1 s).
## Files
orchestrator/helpers.mjs, orchestrator/lib/{helpers,helper-message,shareable,state,alerts,proc,agents}.mjs,
mission-control/{server.mjs,lib/{recent,data}.mjs}, tests, helpers/, setup/{SETUP.md,doctor.sh}, READMEs, docs/05-unverified.md.
## Removed or simplified
- The two copies of `gh pr list --state merged` in alerts.mjs are one `mergedPulls`.
- `hold()` loses its catch for half-made locks, and the lock test loses a job nothing sends.
- `run()`, `openState()`, `tickets()` and the alerts' plain sentence are reused.
- `around()`, the second `escaped()`, the never-set `helpersDir` option and two copies of the page-request check are gone; values are patterns, so `spansOf` has one loop.
## Risks
- A private name listed as `home` stops the path rule from matching behind another machine's name.
- A process still running the old lock code during an update could have its half-made lock taken.
- From reading the code, not seen: two processes clearing a lone `errand` note at once can strip the note from the winner's new lock. Mission control would show a run until that errand ends. Nobody gets the lock twice.
- A project added later never wakes the Owner's Eye for tickets it already had when first seen, even new ones.
- Anthropic's side is untried. The scrubber works by patterns; a name it has never seen in any form passes, as does another person's home path in other capitals.
