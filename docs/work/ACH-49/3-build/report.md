# ACH-49 build report
## What changed and why
- `helpers/`: the eleven personalities, briefing and two environments, taken from the ticket text. One correction: the Housekeeper's description is now in quotes, because its second `: ` made the front matter invalid YAML. The words are unchanged.
- `orchestrator/helpers.mjs` (list, ask, sync, wake), `lib/helpers.mjs` (files, key, money, session), `lib/helper-message.mjs` (facts, scrubbing). `lib/alerts.mjs` starts the helpers detached, so alerts never wait. Mission control has the four new addresses; its page is unchanged. The key file is on the builder's list of secrets.
- Review 1: the lock is taken in one step that carries the process number; the daily limit is read from `~/.achentic/env`; a new project's old tickets wake nobody.
- Reviews 2 to 5 each found another shape of one leak. Now what is removed comes from every piece and every word of every settings value, whatever its name; `helpers/README.md` says what still passes. Review 5: tokens inside a command and the name half of `owner/name` were sent. Fresh agents attacked three times in all and found more (secrets beside other text in a setting, one project name lost, one refused file stopping `sync`, and earlier ones). Those are fixed with tests; the last round's fixes were not attacked again.
- Merged master (ACH-52). The conflicts were imports, one notes file and two `gh` calls. It also broke behaviour the old tests could not see: a ticket merged the new way was missing from `/api/recent`, older ones lost their title, and `--ticket` sent no text. Fixed, with two tests that failed first; on this repository's real history `/api/recent` gave ten right entries in 0.26 s.
- Review 6: the Japanese app lost its name and the word "Japanese" in every message, because `name` in `live.json` did not count as a project name. My earlier "a project's name lost" fix covered only an exact folder or repository name. Fixed, with a test that failed first; on the 52 real titles only "scripts" (from the gate command) is still cut. The second search for a removed ticket text is now part of `ticketTextAt`, and the mission control test that needed its neighbours runs alone.
- Review 7: `/api/recent` built the pull request address its own way and disagreed with the wall; one `prOf` serves both now, and the wall no longer links a non-GitHub project to github.com. Also a note from that review: an `ant` killed while creating a session was booked at $0; it now counts as its budget. Both had a test that failed first.
## Review 8: `/api/recent` listed old tickets as finished last (the helpers got the same list)
- `tidy` saved old merged records again, and `recent.mjs` dated them by that save. 25 of 79 real tickets were also dated by a commit that came later than the merge. Now `mergedAt` wins, then the commit, then the last save. Both had a test that failed first (20 tickets through the real `tidy`). On this machine, `GET /api/recent` on port 7160 now gives the wall's ten in the wall's order. 19 older Achentic tickets still carry their commit's time (hours late): that project has no `mergedAt` yet, and its saved times, which the first `tidy` records, match the wall in the ten records compared.
## Pull request #73's failed check
- The failing test is still unknown: the excerpt names none, and shows it is numbered above about 251. There is no Linux here to reproduce it on. Fixed a flake in this ticket's mission control test (a connection reused after the server closed it): 3 of 25 loaded runs failed, then 0 of 25; with a forced 6.5 s pause it fails without the line and passes with it. It is test 50, so it was not the one in CI.
- Old load flakes, the same on plain master: `ship.test.mjs` "a failed check and a closed pull request" (6 of 6 full loaded runs on each) and `parallel.test.mjs` (48 runs alone: 11 failures on master, 10 here). Unchanged. A likely candidate for the CI failure, not proven. Wants its own ticket.
- After that change: 625 pass on Node 24 and 22. One orphaned test `node` (pid 50487) from a load run is still alive: the sandbox refused `kill`.
## Removed or simplified
Against master: two `gh pr list` calls are one `mergedPulls`, two copies of the page-request check are one `ownJson`, `escaped()` is shared, `addressOf` is gone in favour of `prOf`, the old lock taking is replaced, and `/api/recent` dates every ticket by one expression.
## How it was proved (stand-in for `ant`)
- `sh scripts/gates.sh`: 626 pass, `gates: ok`. Project check not requested since review 8 (no screen changes); the last one before passed 53 flows. A table built from sample settings writes every piece above the limit whole, as path, alone and under another host, each seven ways. It failed before the fix.
- Review 4's eight lines through the real `ask`: all `[removed]`. Review 5's three lines: all `[removed]`. 15 odd 60,000-character findings: 2.1 s at most. All 11 front matters parse with Ruby's YAML. Gate failures on the way: a guide check (a setting read through an inlined variable) and the private-names check (a made-up home path in the helpers page). Both fixed. Lock and money, unchanged since review 1's fix: 160 `ask` processes, 0 overlaps; ten asks at once on $0.60 ended the day at $3.00. Steps 8, 11, 12, 13, 16 fail with their line disabled: [proof.txt](proof.txt).
## The message for an invented blocked ticket (briefing and blank lines left out)
```text
## Who is asking / The watcher of Achentic wakes you, because a ticket is stuck. Nobody is waiting; the owner reads your answer later. / Why is NOT-1 in notes stuck, and what should be done about it?
## What is known / Private addresses, names and paths were replaced by [removed].
### The ticket this is about: NOT-1 in notes / # Show how many notes there are / In one sentence: You see at a glance how many notes you have. / ## Goal / The number of notes stands above the list.
### Its latest finding / The gates (sh scripts/gates.sh) exited 1: / not ok 3 - the count shows every note / expected 2, got 0 in [removed] / Ask [removed], or look at [removed] / [removed] slept, so ssh [removed] and [removed] were tried: [removed] / GET [removed]?status=up 404
### Its history
- 2026-12-22T10:00:00.000Z NOT-1 Show how many notes there are: started
- 2026-12-22T11:00:00.000Z NOT-1 Show how many notes there are: blocked: still failing after 3 attempts
### The ten finished last / - 2026-12-23T15:56:05.000Z notes NOT-0: You can write a note and find it again tomorrow.
### Public repositories, which you can clone / - notes: https://github.com/someone/notes
### Every ticket, the newest first
- notes NOT-2: Search. Status queued, tries 0, cost $0.00, waits for NOT-1
- notes NOT-1: Show how many notes there are. Status blocked, tries 3, cost $4.20
- notes NOT-0: Write a note. Status merged, tries 0, cost $0.00
```
## Not verified, and known limits
- Anthropic's side: `ant` is not installed here; statuses, stop reasons and costs met a stand-in only. No real `gh repo view`, no watcher under launchd. The scrubber works on patterns and pieces. It cannot promise that no spelling gets through. A question accepted while money is left, but used up while it waits, saves no answer.
