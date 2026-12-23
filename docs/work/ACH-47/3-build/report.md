# ACH-47 build report

## What changed and why
- Guides now describe the code: a 68-line front page, a shorter crash course, one setup guide for how it really runs, corrected component READMEs. Open-questions table cut to rows 7, 8, 10, 11, 12 (4, 5 concerned the removed research; 9 an API key nothing uses).
- New `orchestrator/test/guides.test.mjs`: names file and line for a dead link or an `ACHENTIC_` setting no code reads. A read, not a mere assignment, counts.
- `setup/new-project.sh` no longer prints "New ticket", a button that is gone.

## Removed or simplified
- Files (lines): `Agentic dev cycle.pdf` and `.pptx`, `Deploy on Mac mini.pptx` (binary); `docs/01` (85), `03` (135), `04` (119); `tools/decks/` (890); `reports/` (166); `research_notes/` (1288); `orchestrator/install-launchd.sh` (31), `launchd/` (37).
- Last commit holding them: `3014e46`. Bring one back: `git checkout 3014e46 -- "<path>"`.
- `pstackFor`, `export` on 11 names, colour `--ok`, the unused parameter of `story()`. `knip` reports nothing after.
- Guide lines before to after: README 103/68, 00 252/152, 02 78/78, 06 51/51, 07 65/67, 08 57/57, 09 78/80, SETUP 140/130, agent-user 104/102, orchestrator 332/330, mission-control 234/209, sensors 76/76, glitchtip 93/93, uptime-kuma 54/54, intake 63/63.

## Proof
- `sh scripts/gates.sh`: 480 pass, 0 fail (478 before). Project check: the same 50 flows pass before and after; pop-up screenshots compared by eye differ only in a clock. 136 of 219 differ byte for byte and were not all opened.
- New test with a wrong link and `ACHENTIC_MADE_UP` added to `docs/09`: exit 1, `09:81: links to no-such-page.md`, `09:82: names ACHENTIC_MADE_UP`; restored: exit 0.
- Item 1, matches in guides before/after (case ignored): `nothing is scheduled|no real app|not scheduled|anything unattended|status, 2026-11-23` 4/0; `you read the verdict|you press merge|you push|except you|by you\.` 15/0; `one ticket at a time|3 tickets a day|every 30 minutes|one ticket per run` 9/0; `New ticket|form to file` 4/0; `merge, send back|panel opens|\(button: merge\)` 6/0; `every step.*discord` 0/0 (already gone); `docs/verdicts` 1/0.
- A separate agent checked the guides against the code and found 20 false claims, mostly in untouched sentences; all corrected. Not re-reviewed afterwards.

## Commands in the guides
- Run: `gates.sh`, `node --test`, `status.sh`, `install-services.sh` (throwaway HOME), mission control and demo home (port 7170), `reporter.mjs --once`, `orchestrator status`/`decide`, `alerts.mjs --once`, `git checkout` targets (presence only), the TypeScript example's `npm ci` and gates, `drive.mjs all` (by the orchestrator).
- Only read: `doctor.sh`, `new-project.sh`, `orchestrator run`/`retry`/`review`, `intake`, both sensors (need Claude, GitHub or a live app); `run-tickets.sh`, `keep-tickets-running.sh`, `install-launchd.sh`, `install-daemon.sh`, `launchctl`, `sudo` (start real jobs or need rights); `docker compose`, `git clone` (no Docker, no network).

## Gate failures
The new test first counted an assignment as a read, and flagged `ACHENTIC_PORT`, which is only set: the pattern was fixed and two pages now name `PORT`.

## Not verified, and left alone
- The web-page click paths (Uptime Kuma, GlitchTip, GitHub, Discord) and older measured numbers.
- The service from `setup/bin/mission-control.sh` listens on `0.0.0.0` unless told otherwise. The README now says so; behaviour unchanged.
- The server still accepts `merge` and `reject` although no button sends them. `ship.test.mjs` has an unused import; tests were left unchanged.
