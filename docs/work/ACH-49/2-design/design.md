# ACH-49 design
## Found
- Merges reach the watcher through `checkMerged` and `createVersions`, stuck tickets through `checkBlocked` (orchestrator/lib/alerts.mjs).
- The first try's "helpers queue on one lock" did not hold: `lock()` made the folder first and wrote the process number second, so a second process took it for abandoned. The run, the publisher and mission control's errands take this lock too.
- Later reviews failed on scrubbing, each on the next shape of one leak: whole settings values and a few known shapes were removed, but a log rarely writes a secret as the whole value.
## Shapes considered for the lock
1. Wait before calling a numberless lock abandoned: still a race, only rarer.
2. A second lock around stale removal: its own holder can die, so the same problem again.
3. Chosen, in state.mjs: prepare `lock.<pid>/` with `pid` (and `errand`) and rename it to `lock`, which fails when a lock is there. A dead lock is removed only by the process that renames its `pid` to `claim-<pid>`; `unlock` renames the folder away before deleting it.
## How the scrubber decides (orchestrator/lib/helper-message.mjs)
- From the settings, not from guesses about them: `env`, `helpers.env` and the four JSON files in every folder under the home; every value, whatever its name or content.
- Each value, and the line as written, gives itself, its comma and `;` entries, every word (also cut at punctuation, query keys left out) and of each address the user, password, host, path, query and fragment values; each also percent-decoded.
- One rule for what passes: under six characters or only digits. Only extra: settings named like a secret (or org, project, statusPage) are also cut from three characters, as words.
- Beside that, shape rules for home paths, e-mail addresses, webhooks, home-network addresses and machine names.
- Every rule marks spans on the same text, the union is cut once, and a second pass catches what the cut exposes. Spans inside a public repository's address stay. Colour codes and `\/` are undone first.
- Rejected: one more special case per finding (failed three times); running rules one after another (one hid another's match); keeping only words that look like secrets (a password of letters passes).
- A project's name is its folder, its repository and `name` in `live.json`; a piece that is whole words of one stays. Before, only an exact folder or repository name did, so "Learn Japanese" lost both words.
## After merging master (ACH-52)
- A merge now deletes a ticket's files and leaves a `docs/ADR.md` entry. `/api/recent` takes title, sentence and pull request from it, and `--ticket` reads the text from before its removal.
- The time is the state record's `mergedAt`; without one, the commit that first added the verdict or the entry; for a ticket with neither, the record's last save. `tidy` moves the last save and keeps the merge in `mergedAt`, and a commit can reach the branch hours after its merge. Not chosen: the wall's own rule (log lines first), which would need every ticket's whole card.
- The wall and `/api/recent` share `prOf`: state record, then log entry, then commit subject; an address only for a GitHub origin. Only `/api/recent` has the subject, so a merged ticket with neither record nor entry has a pull request there and none on the wall.
## After pull request #73's failed check
- The excerpt names no test. It keeps `not ok` lines in order and shows none up to test 251, so the failure lies above (mission control lies below). Here all 625 pass on Node 22 and 24.
- Under load, mission-control/test/helpers.test.mjs test 8 fails: the synchronous test before it holds the loop past the server's 5 s keep-alive, so the next POST reuses a closed connection. Chosen: the test server keeps connections. Not: retries, or moving one of the blocking tests (another blocks too).
- ship.test.mjs "a failed check and a closed pull request" and several parallel.test.mjs tests fail under load on master too. Not this ticket's; left alone.
## Other data
- A helper is its file; `web` only when a web tool is on in it. A value YAML cannot read unquoted refuses the file, and `sync` goes on past one `ant` refuses. Under <home>/helpers/: apply/, synced.json, answers/, spend.json (reserved before a run, corrected after), helpers.log.
- Watcher: `seen.woke` {eventKey: true}. A project's first pass records `project:<app>`; the tickets it holds then are not reported as filed.
## Files
orchestrator/helpers.mjs, orchestrator/lib/{helpers,helper-message,shareable,state,alerts,proc,agents}.mjs,
mission-control/{server.mjs,lib/{recent,data}.mjs}, tests, helpers/, setup/{SETUP.md,doctor.sh}, READMEs, docs/05-unverified.md.
## Removed or simplified
Against master: the two `gh pr list --state merged` calls are one `mergedPulls`, the two copies of the page-request check are one `ownJson`, `escaped()` and `prOf` are shared, the old lock taking is replaced, and `/api/recent` dates every ticket by one expression.
## Risks
- Over-removal: the gate and check commands, the words in their paths (`scripts`, `verify`), a base branch and `127.0.0.1` read `[removed]`, also in ticket titles and, if such a word is also one of the message's labels, there too.
- The scrubber cannot promise that nothing private passes. `helpers/README.md` lists what is known to; a spelling nobody has tried may too.
- A process still running the old lock code during an update could have its half-made lock taken.
- From reading the code, not seen: two processes clearing a lone `errand` note at once can strip it from the winner's new lock. Nobody gets the lock twice.
- A project added later never wakes the Owner's Eye for tickets it already had when first seen. Anthropic's side is untried.
