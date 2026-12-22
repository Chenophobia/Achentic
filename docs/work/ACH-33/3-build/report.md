# ACH-33 report

## Changed
`orchestrator/lib/alerts.mjs` now posts one Discord embed per alert (no `content`, no `flags:4`), via four `*Embed()` builders sharing `fieldStamp` (today → `<t:unix:t>`, else `<t:unix:f>`), `shortNameOf`/`mergedSentence`/`blockSentence` (`Short name:`/`In one sentence:` lines, else heading/Goal fallback), and 300/256-char clipping.

Three fixes: (1) a `folder` value (`app.name`, or `basename(repo)` for an extra repo) carries the mission control anchor, separate from the displayed `repoTitle`; (2) Kuma heartbeat `time` goes through `toUtcIso()` first, so a zone-less string reads as UTC under any `TZ`; (3) `alertSubject()` splits an alert-file key into the app's `repoTitle` (Project, once) and the humanized remainder (title), replacing one `subject` reused for both.

`orchestrator/README.md`'s "Alerts to Discord" section is rewritten to match.

## Removed or simplified
`quote()`, `cap()`, the four old `*Message()` builders, and `MESSAGE_LIMIT`/`REASON_LINES`/`REASON_CHARS` are gone — see design.md.

## Proved
`node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` → 334 pass, 0 fail. `sh scripts/gates.sh` → `gates: ok`.

`alerts.test.mjs` covers each fix on its own (checked against the pre-fix code by hand before fixing), every card's field order, the multi-ticket card, and a 12-ticket PR plus a 6-line reason for the character limits.

One card of each kind, as the stand-in webhook received it: Blocked (folder `learn-japanese-anki` ≠ GitHub `Learn-Japanese-Anki`) — title `Blocked: Something`, `Project` `Learn-Japanese-Anki`, link `[Open ticket](https://example/#learn-japanese-anki)`. Merged, one ticket — title `Merged: Talk tab: typed conversation partner`, `Ticket` `LJA-19`, `Pull request` `#8`. Merged, several — title `Merged: 4 tickets`, `Ticket` `LJA-19, LJA-20, LJA-21, LJA-22`, sentence one short name per line. Down (alert file `notes-live-check`) — title `Down: Live check`, `Project` `notes` once. Back up (uptime) — title `Back up: Learn Japanese (public)`, `Down for` `14 min`, sentence `Answering again.`.

## Not verified
Whether a phone push notification shows a title for an embed-only message (the ticket's own note) — unchecked, `content` stays empty as asked. The orchestrator's headless post-build check runs outside this sandbox.

## Playbook
Feature, from `/pstack:poteto-mode`: traced the module, wrote the design with a Removed-or-simplified pass, delegated the rewrite to one `poteto-agent` scoped to the single coupled file, then finished the test rewrite and doc update myself after that agent's session was cut off mid-task (its uncommitted diff was sound; verified and completed it), and confirmed gates/tests before committing.
