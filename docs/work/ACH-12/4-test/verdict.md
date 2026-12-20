All checks complete. No processes or listeners left behind — I ran only `scripts/gates.sh` (completed) and read-only commands.

---

# ACH-12 verifier report — "An idea shows the id it will get from the moment it is filed"

**Principles that shaped this review** (poteto-mode): *Prove It Works* — I judged against the real gate run, the real test suite, and the orchestrator's real browser-drive evidence, not the author's claims; *Subtract Before You Add* and *Minimize Reader Load* — I traced whether the refactor genuinely removed the per-file rescan and left nothing dead.

## What I ran
- `sh scripts/gates.sh` → **`gates: ok`**. This repo's `gates.sh` runs two stages only: `no comments` (greps `orchestrator sensors intake mission-control` for `//`/`/*`) and `tests` (`node --test …`). **206 tests pass, 0 fail.**
- Read `.verify-evidence/orchestrator-drive.txt`: `node tools/verify/drive.mjs all` → **24 flows PASS, exit 0**, including the new `idea-1440`, `idea-1100`, `idea-390`. I could not run the browser flows myself (no headless Chrome in the sandbox, as expected); I read the orchestrator's post-build run.
- Read the full diff vs `master`, the design note, the build report, and traced the changed code paths (`forecastIds`, `inbox(app)`, `inboxIdeas`, `label()`, `openDetail`/`refresh` renumber handling, addressing).

## What I found
- **One shared function, as the ticket demands.** `forecastIds(repo, count)` in `sensors/lib/tickets.mjs` is the single source. `nextId` collapses to `forecastIds(repo, 1)[0]`; `drainInbox` calls it once per batch (was once per file); mission control's `inbox()` and the orchestrator's `inboxIdeas()` both call it. The step-4 test runs `nextId` once per file as the orchestrator does and asserts equality with `forecastIds` — the equivalence holds because each `commitTicket` lands under `tickets/` so the per-file `nextId` increments in lockstep.
- **The refactor subtracts.** The per-file repo rescan in `drainInbox` is gone; `nextId`'s arithmetic is gone into `forecastIds`. `nextId` is correctly **kept** (not dead) — `verify-live.mjs`, `errors.mjs`, `issues.mjs` still file single tickets through it. No near-duplicate of the numbering logic remains.
- **Addressing untouched (done-check 7).** `keyOf`, the hash handler, and `ticket(app,…,id)`'s `inbox(app).find(item => item.id === id)` all key on the raw filename `id`; only the *label* changed. An idea is still reachable by its raw-id address and a numbered ticket by its number — by construction of the diff.
- **Renumber-while-open (done-check 6)** is real: `openDetail` stores `S.selNumber` from the idea's forecast number (`ticketNumber(forecastId)`), and `refresh()` reattaches the open panel to the ticket that acquires that number when the old key vanishes. The browser flow exercises this end-to-end and passes at all three widths.
- **No escape hatches.** JS/`.mjs` only; the change adds no `any`, no non-null assertion, no `ts-ignore`/`ts-expect-error`, no unsound assertion. The only new operators are `??`/`?.`, which are sound.
- **One report inaccuracy (note, not a defect in the code).** `3-build/report.md` says `sh scripts/gates.sh` is "green (lint, types, knip, duplication, the test suite above)". This repo's `gates.sh` runs only `no comments` + `tests` — lint/types/knip/duplication are the *app/template* gates, not Achentic's own. The code and its substance are described accurately; only this parenthetic about the toolchain is wrong.

## What I could not check
- The browser flows directly (no headless Chrome in-sandbox). I relied on the orchestrator's `.verify-evidence/orchestrator-drive.txt` (all 24 PASS), as instructed. Done-checks 1–3 and 6 rest on that evidence plus the unit/integration tests; 4, 5, 7 are proven by tests and the diff.
- No `scripts/docs-standard.json` exists, so there was no separate documentation-writer pass to review; `mission-control/README.md` was updated by the author and correctly describes the forecast-id behaviour in one line.

CHECK done-check 1: PASS - The `sensors` test produces ACH-10/11/12 from ACH-1..9 + three inbox files, and the `idea` browser flow confirms the inbox card shows a `KEY-number` forecast id.
CHECK done-check 2: PASS - The orchestrator-status test shows `APP-2: idea — …`, and `label()`/the `idea` flow show the forecast id on the card and panel; All-tickets and the table share the same `label()` read from code.
CHECK done-check 3: PASS - The `idea` flow asserts the forecast id is never literally "new" and the card/panel show it; status stays "Idea, not yet a ticket" via `metaOf`.
CHECK done-check 4: PASS - `forecastIds` is the one function both sides call and the step-4 test compares it against per-file `nextId` with tickets under ready/rejected/loose.
CHECK done-check 5: PASS - The mission-control test asserts `waitsFor` from a `Depends on:` line, `metaOf` renders "Waiting for …", and the `idea` flow confirms a non-empty `waitsFor`.
CHECK done-check 6: PASS - The `idea` flow renumbers the inbox file and asserts the panel stays open keyed to the numbered ticket at all three widths; `S.selNumber` logic backs it.
CHECK done-check 7: PASS - The diff leaves `keyOf`, the hash, and the raw-id ticket lookup unchanged; only the label changed, so idea and numbered addresses both still resolve.
CHECK typing: PASS - The change is `.mjs`; it adds no `any`, non-null assertion, unsound assertion, or ts-ignore/ts-expect-error.
CHECK comments: PASS - The `no comments` gate passes over orchestrator/sensors/intake/mission-control, and the only `tools/verify` comment touched was an existing "seven→eight" edit, not a new comment.
CHECK subtract: PASS - `drainInbox`'s per-file repo rescan and `nextId`'s duplicate arithmetic were removed and folded into the single `forecastIds`.
CHECK lean: PASS - No near-duplicate numbering logic remains and `nextId` is still used by three single-ticket callers, so nothing is left dead.
CHECK notes: PASS - The design note and build report describe the code accurately; the only slip is the report's gate parenthetical ("lint, types, knip, duplication") naming app gates this repo's `gates.sh` does not run.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`; the author's one-line `mission-control/README.md` update matches the code.

VERDICT: PASS+NOTES
