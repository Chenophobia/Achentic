# ACH-35 report

## What changed and why
New `orchestrator/lib/versions.mjs`: semver parse/format/compare/bump, `Version:` line reading, `live.json` loading and validation, a timed running-commit check (reuses `proc.mjs`'s `run`), and the three GitHub calls (`release list`, `release create`, `api .../compare/A...B`, the last via the `{owner}/{repo}` placeholder `gh` already resolves from `cwd`). `orchestrator/lib/alerts.mjs` reads every app's `live.json` once per pass (`liveByApp`), skips the Merged card for a live app, and adds `checkVersions` (creates releases, throttled with the existing 5-minute `seen.ghCheckedAt` alongside `checkMerged`) and `checkVersionsUp` (runs every pass, only for apps with something waiting, posts the new blue "New version" card and the red "Not up yet" card). Dedup for "has this pull request been versioned" is read from GitHub itself each pass (`release list` + `compare` against the latest tag), never from `seen`, so a lost memory file or a stopped watcher cannot create two versions for one pull request — proved by a test that drops `seen` mid-stream and asserts no second release.

## Removed or simplified
Nothing shrank: this is new surface with no prior partial version to fold into. `mergedTicketInfo` was split into `ticketTextAt`/`ticketInfoFrom` so `versionTicketInfo` (which also needs a ticket's `Version:` level) reuses the same text-reading and fallback-to-title logic instead of a second copy.

## How I proved it
`node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` — 356 pass, 0 fail. `sh scripts/gates.sh` — `gate: no comments`, `gate: tests`, `gates: ok`. 18 new tests in `orchestrator/test/alerts.test.mjs` cover the ticket's done-check steps 1, 2, 4–14 and the numeric semver compare, each against a throwaway git repo and the extended `fake-gh.mjs` (new `release create`/`release list`/`.../compare/` handling, a `release-fail` marker to simulate GitHub refusing). I also ran a one-off script (not committed) reproducing three real scenarios end to end and printed the exact Discord bodies, since the ticket's "Proof wanted" asks for them verbatim:

Single-ticket up card: `New version: App 1.1.0`, fields `Type: New feature`, `Before: 1.0.0`, `Ticket: AP-1`, sentence `You can chat with a typed partner.`, link `[Open the app](https://app.test) · [All that changed](https://github.test/me/app/releases/tag/v1.1.0)`.

Three-versions-at-once card (12 tickets across the batch): title `New version: App 2.0.0`, `Type: Big change` (the biggest among the three), `Before: 1.1.0` (what ran before any of them), `Ticket` lists all 12 ids, the sentence field is ten ticket lines then `and 2 more`.

Not up yet card: title `Not up yet: App2 1.1.0`, fields `Project: App2`, `Merged: <t:…:t>`, `Still running: 1.0.0`, sentence `It was merged, but the app has not picked it up.`, link `[See the change](https://github.test/.../releases/tag/v1.1.0)`.

`gh release create` was called with exactly `["release", "create", "v1.1.0", "--target", "<merge commit>", "--title", "App 1.1.0", "--notes", "- You can chat with a typed partner. (AP-1, #2)\n\n[All changes since the version before](<repo>/compare/v1.0.0...v1.1.0)"]`.

## Gate failures and how I resolved them
None on this pass — the implementing agent had already made `alerts.mjs`/`versions.mjs`/`fake-gh.mjs` consistent before I reviewed; the only thing missing when I took over was the test file and a commit, both now done, and both gates are green.

## What I could not verify
No real `docker inspect` or `git rev-parse` was run — `runningCommit` is exercised only through a stubbed `run` (`config.runCommit`) in tests and my own one-off script, never a real deployed app. GitHub's real `compare` endpoint was never called; `fake-gh.mjs` mirrors `ahead`/`behind`/`identical`/`diverged` with `git merge-base --is-ancestor` both ways against the test's own throwaway repo, which is a reasonable model but not the real API. The baseline-seeding path for a release that already exists beyond the running commit at the very first run (memory lost, releases pre-dated the watcher) gets the version number but no ticket text or `mergedAt` (test "a lost memory file..." covers the behaviour, not full-fidelity backfill) — an accepted limitation, noted in the design.
