I have everything I need. No background processes were started (only one-shot `node`/`git`); nothing is listening on 7170–7179. All imports are present, gates pass, and I verified the data-layer behavior live.

## Verification of ACH-32 (branch `agent/ACH-32` vs `master`)

### What I ran
- `sh scripts/gates.sh` → **exit 0**, `gates: ok`, 346 tests pass / 0 fail (329→346 reflects the new tests).
- The project's own check `node tools/verify/drive.mjs all` drives mission control in a **real headless browser**, which cannot start in this sandbox, so I did not run it; `.verify-evidence/orchestrator-check.txt` is not yet present (the orchestrator runs it after me). This ticket's done-checks are CLI/data-layer, not the page (the ticket explicitly excludes showing `additions` on the page), so the browser flows don't exercise this change anyway.
- Live runs beyond the author's tests, on a scratch project (`001-thing` ready + one addition + one idea in the inbox):
  - `inboxIdeas`/`inboxAdditions` → `ideas:[{id:"MYA-2","Second idea"}]`, `additions:[{id:"001-thing","Follow-up"}]`.
  - mission control `tickets()` → the addition is absent from the list; `001-thing` carries `additions:["Follow-up"]`; the idea is `MYA-2`.
  - `joinReason` / `addTo` edge cases: merged-but-still-in-`ready` → `"merged"` (not joinable); open ready → `undefined`; multi-id `Add to:` takes the first; trailing `.` stripped; the template placeholder `<id…>` → `undefined` (won't accidentally join).

### What I found
- **Code matches the notes.** `joinReason` is the single shared decision in `sensors/lib/tickets.mjs`, read by both the orchestrator and mission control; the merged-while-still-in-`ready` risk the design flagged is handled (`isJudged` checked before joinability). The merge-with-master import-union is exactly as described.
- **Subtraction done.** `inboxFiles`/old `inbox` were replaced in place by the classify-then-handle path; no "every file becomes a ticket" branch left beside the new one.
- **One minor note (lean):** `classified` and `inboxEntries` exist in both `pipeline.mjs` and `data.mjs` as thin per-module adapters (config-shape vs app-shape). This mirrors the repo's pre-existing split between the two readers and passes the copy-paste gate; only the drift-prone decision (`joinReason`) was shared, which is the right call. Acceptable, worth recording.

### What I could not check
- The browser project-check (sandbox: no headless Chrome) — the orchestrator runs it after me.
- The template's own gates (`template/scripts/check-docs.mjs`) — not run here; the change only touches `template/tickets/TEMPLATE.md` and `template/CLAUDE.md`, which that docs-shape check does not cover, so low risk.
- The full `drainInbox` join/commit end-to-end live (needs the mocked builder); it is proven by the passing orchestrator tests that run the real `drainInbox` via `runOnce`, and I confirmed the numbering/classification live.

CHECK done-check 1: PASS - the "How big a ticket is" six-point rule is in all five files, byte-identical across the two templates and `orchestrator/README.md` and stating points a and b plus a pointer in `intake/README.md` and `template/CLAUDE.md`.
CHECK done-check 2: PASS - both ticket templates add `Add to:`, `Short name:` and `In one sentence:` beside `Depends on:`, each with a one-sentence description.
CHECK done-check 3: PASS - the passing orchestrator test runs the real `drainInbox` and shows the addition merged as `## Added <date>: <title>` before `## Constraints` with headings demoted, committed `<id>: added: <title>`, the inbox file gone, and the next idea keeping its number; I confirmed live the addition takes no number.
CHECK done-check 4: PASS - the passing orchestrator test shows an ineligible target become its own ticket with `Add to:` rewritten to `Follows:` and a one-line reason, and I confirmed live `joinReason` returns the blocking word.
CHECK done-check 5: PASS - I ran `inboxIdeas`/`inboxAdditions` and `tickets()` live: the file shows as `001-thing: addition: Follow-up`, the idea renumbers to `MYA-2`, and `001-thing` carries `additions:["Follow-up"]` while the addition is absent from the list.
CHECK typing: PASS - plain JavaScript; the diff adds no any, non-null assertion, unsound type assertion or ts-ignore.
CHECK comments: PASS - the diff adds no `//` or `/* */` comment to any `.mjs` file.
CHECK subtract: PASS - `inboxFiles` and the old `inbox` body were replaced in place by the classify-then-handle path in both modules, and the shared decision was lifted into one `joinReason`.
CHECK lean: PASS - no dead code remains; the only near-duplicate is the thin per-module `classified`/`inboxEntries`, which mirrors the repo's existing orchestrator/mission-control split and passes the copy-paste gate.
CHECK notes: PASS - the design note and build report describe what the code does, including the import-line merge resolution.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`, so no separate documentation pass applies.

VERDICT: PASS+NOTES
