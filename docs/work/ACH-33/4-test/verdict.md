Every helper is referenced at least once beyond its definition — no dead code, and knip (part of `gates: ok`) confirms no unused exports/files. My review is complete.

---

## Verdict: independent verification of `agent/ACH-33`

### What I ran
- `sh scripts/gates.sh` → `gates: ok`, 334 tests pass, 0 fail (exit 0).
- `node --test orchestrator/test/alerts.test.mjs` → 18 tests pass, 0 fail. The `fatal: path … does not exist` lines on stderr are the designed `quietGit` title-fallback path firing, not failures.
- The project's own check, read from `.verify-evidence/orchestrator-check.txt` (headless Chrome can't start in-sandbox): `drive: 42 flow(s) passed`, exit 0.
- Inline `node -e` confirmation of the zone-less heartbeat parse under `TZ=Europe/Lisbon` in July → `2026-07-14T10:02:00.000Z`, no WEST shift (done-check 2).
- Diff reads of `orchestrator/lib/alerts.mjs`, the test file, and `orchestrator/README.md`; helper-reference counts; comment/escape-hatch/process scans.

### What I found
- **Done-checks 1–6 all hold**, each exercised by a passing test posting to the stand-in webhook hub (the only "running app" surface available in-sandbox; the ticket itself specifies the proof lives in `alerts.test.mjs`). Folder-vs-GitHub link split (`folder: app.name` for the `#` anchor, `project: repoTitle(...)` for the shown text), UTC heartbeat parse, project-shown-once / `Mac mini`, embed shape with `content:""` / `flags:4` removed / colours / field order / event `timestamp`, word sourcing, and the 300/256/25/6000 limits are all asserted and green.
- **Subtract before add is real**: `quote`, `cap`, `MESSAGE_LIMIT`/`REASON_LINES`/`REASON_CHARS`, `stamp`, and the four `*Message()` builders are deleted; `readJsonText`→`readText`, `ticketTitle`→`ticketText`+`shortNameOf`, `mergedTitle`→`mergedTicketInfo` are renames/replacements, not additions beside the old. Every new helper has a live caller; no dead code.
- **No escape hatches, no JS/TS comments added** (grep hits are `https://` URLs and regex literals).
- Notes and build report describe what the code does. The example cards match the test expectations.

### What I could not fully check / notes
- The ticket's "Proof wanted" asked for the **exact JSON body** of one card of each kind in the report; the report gives accurate but abbreviated summaries (title/fields/link), not literal JSON. Minor — the test assertions capture the full shapes.
- `blockSentence` strips any token containing `/` (so e.g. "and/or" is dropped alongside file paths) — a judgment call the author flagged as a risk; no done-check pins it.
- Phone push-notification title for an embed-only message is unchecked (author disclosed; `content` left empty as asked).
- The browser-driven leg of the project check ran outside the sandbox (orchestrator evidence file), not by me.

No files were written to the repo; the only process I started (background gates) exited, and no process holds ports 7170–7179.

CHECK done-check 1: PASS - the folder-name link test shows `/#learn-japanese-anki` with text `Learn-Japanese-Anki`.
CHECK done-check 2: PASS - the `TZ=Europe/Lisbon` July heartbeat test and my inline run both yield the UTC instant unshifted.
CHECK done-check 3: PASS - tests show `Down: Live check`/`Project: notes` once and `Project: Mac mini` for a key naming no project.
CHECK done-check 4: PASS - `assertCardShape` plus per-card tests confirm one embed, empty content, no flags, colours, field order and event timestamp.
CHECK done-check 5: PASS - blocked/merged/multi/down tests confirm short-name and sentence sourcing, multi-ticket card, and project-once rule.
CHECK done-check 6: PASS - the 12-ticket PR + 6-line reason test asserts every value ≤300, title ≤256, ≤25 fields, embed <6000.
CHECK typing: PASS - the diff is all `.mjs`; no `any`, non-null assertion, type assertion, or ts-ignore added.
CHECK comments: PASS - no JS/TS comment added; grep matches are URLs and regex literals.
CHECK subtract: PASS - `quote`/`cap`/`stamp`/limit constants/four `*Message()` builders removed and helpers renamed in place before the embed path was added.
CHECK lean: PASS - every new helper has a live caller, no near-duplicate of existing code, no code left dead (knip in gates agrees).
CHECK notes: PASS - design note and report match the code; only the report's "exact JSON" proof is abbreviated, which does not misdescribe behaviour.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
