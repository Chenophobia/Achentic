All checks complete and no server processes remain. Here is my verdict.

---

# Independent verification — ACH-8 (Take + New ticket out of mission control)

## What I ran
- `sh scripts/gates.sh` → `gates: ok`, **178/178 tests pass**.
- Built the demo home (`mission-control/test/support/demo-home.mjs`) and drove the **real running server** over HTTP on port 7160–7162 (in-process, each closed cleanly; no browser, per sandbox). No `tools/verify/drive.mjs` exists in this repo, and `.verify-evidence/orchestrator-drive.txt` is not present yet — the orchestrator runs the browser flows after me.
- Read the full diff, the design note, the build report, and the `docs/05-unverified.md` entry.
- Grepped for leftover `fileIdea`/`openNew`/`newt`/`New ticket`/`#modal` references and for orphaned inline helpers.

## What I found (on the running app)
- **Served page**: no `+ New ticket`, no `New ticket`, no `id="newt"`, no `id="form"`, no `openNew`, no `id="modal"`. Needs you / Overview / All tickets / `?` all present. The no-ticket message now reads "Add a file under tickets/ready in the project's repository."
- **`POST /api/apps/<project>/tickets` → 404**, and the `inbox` folder was **not** created. `fileIdea`, `slug`, `idea()`, `FIELDS` are gone from the diff; gates (knip) pass, so no dead export remains.
- A **hand-dropped `inbox/*.md` file shows as a waiting idea** ("Hand idea") and its detail panel opens (Plan text served).
- **Decision route still works**: `POST .../decision {action:"retry"}` on a real review ticket returned **202**. `orchestrator/` diff is **empty** (0 lines). Preview route is reached and unchanged (returned 400 only because the demo app has no preview command configured — not a routing change).
- **Lean**: every surviving `.modal` CSS rule (`.modal`, `.modal.on`, `form`, `h3`, `label`, `input`, `.fa`, `.bad`) is used by `#login`; the verifier-caught dead `textarea`/`select`/`::placeholder` rules were removed in the build. Inline helpers `call`/`api`/`toast`/`setBooks` all still have callers — nothing orphaned.

## What I could not check
- **Step 8** (no gap/overlap at 1440/1100/390 px): no headless browser in the sandbox. The button is structurally removed from `#acts` (a flexbox with `gap`), read from CSS only. The orchestrator's later drive run is the real check.
- Step 4's *numbering at next run* is read from unchanged `orchestrator/` code, not executed.

## Notes
- The design note says "`#modal`'s CSS … stays"; the build then correctly trimmed `.modal textarea`/`select`/`::placeholder` as dead and narrowed the selector to `.modal input`. The code matches the **build report**; the design note slightly overstates. Minor, self-corrected.
- `docs` is N/A: there is no `scripts/docs-standard.json`, so no separate doc-writer note exists. The author's own doc edits (`mission-control/README.md`, `docs/00-crash-course.md`) are accurate, and no stale "New ticket" reference survives anywhere in `README.md`, `docs/`, `setup/`, `intake/`.

CHECK done-check 1: PASS - On the running server the page has no + New ticket button, form, modal markup or openNew script, and Needs you / Overview / All tickets / ? remain.
CHECK done-check 2: PASS - POST /api/apps/<project>/tickets returned 404 and the inbox folder was not created; fileIdea and its only callers are removed.
CHECK done-check 3: PASS - A hand-placed inbox file showed as a waiting numberless idea and its detail panel opened on the running server.
CHECK done-check 4: PASS - The orchestrator diff is empty, so inbox numbering is untouched; the next-run numbering itself was read from unchanged code, not executed.
CHECK done-check 5: PASS - The no-ticket message on the running page now points to a file under tickets/ready in the project's repository.
CHECK done-check 6: PASS - The page carries no "New ticket" text and README.md was rewritten to "Where tickets come from" naming tickets/ready; no stale form reference remains in any doc.
CHECK done-check 7: PASS - The decision route returned 202 for a valid action on a real ticket and preview/decision routes are unchanged in the diff.
CHECK done-check 8: N/A - No browser can start in the sandbox; the closed-up top bar at 1440/1100/390 px was read from the #acts flexbox gap, and the orchestrator's drive run is the real check.
CHECK typing: PASS - The change is plain HTML/CSS/JS/.mjs and adds no any, non-null assertion, type assertion, ts-ignore or ts-expect-error.
CHECK comments: PASS - The diff adds no JavaScript or TypeScript comment.
CHECK subtract: PASS - It is a net deletion: fileIdea, slug, idea(), FIELDS, openNew, four listeners, the Escape branch, the modal markup and dead .modal CSS all went before a few reworded strings were added.
CHECK lean: PASS - No near-duplicate was added, every surviving .modal rule is used by #login, and no inline helper lost its last caller.
CHECK notes: PASS - The build report accurately describes the code including the CSS refinement; the design note's claim that all .modal CSS stays is a minor overstatement reconciled by the build report.
CHECK docs: N/A - The repository has no scripts/docs-standard.json, so no separate documentation-writer note applies; the author's own doc edits are accurate and leave no stale reference.

VERDICT: PASS+NOTES
