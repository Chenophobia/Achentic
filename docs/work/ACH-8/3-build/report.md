# ACH-8 report

## What changed and why
Removed the "+ New ticket" feature end to end, per the owner's 2026-12-20 request: mission
control shows and decides, it no longer files tickets.

- `mission-control/public/index.html`: deleted the `#newt` button and its CSS rule, the
  `#modal`/`#form` "New ticket" markup, `openNew()`, its four event listeners (`#newt` click,
  `#cancel` click, `#modal` outside-mousedown, `#form` submit) and the Escape-key branch for
  `#modal`. The parts of `.modal` CSS that `#login` (the only surviving `.modal` element) actually
  uses stay; the parts it doesn't — `.modal textarea`, `.modal select`, `.modal ::placeholder` —
  are deleted too (bug-fix round, below). The empty-chambers message and no-ticket text now point
  at `tickets/ready` instead of the button.
- `mission-control/server.mjs`: deleted the `tickets` POST branch, `idea()`, `FIELDS`, and the
  `fileIdea` import. An unmatched `POST /api/apps/<project>/tickets` now falls through to the
  same 404 as any other unknown action.
- `mission-control/lib/data.mjs`: deleted `fileIdea` and the `slug` helper it alone used, and the
  `mkdirSync`/`writeFileSync` imports they alone needed. `inbox()` and the orchestrator's
  `drainInbox` are untouched — a hand-placed file still numbers and commits normally.
- `mission-control/README.md`, `docs/00-crash-course.md`: reworded the "where tickets come from"
  text away from the form, toward `tickets/ready` and the still-working inbox/GitHub-issue paths.

## Removed or simplified
`fileIdea`, `slug`, the four form event listeners, `openNew()`, one Escape branch, one `post()`
branch, `idea()`, `FIELDS` — all dead once the form that called them is gone. No new code was
added anywhere; this ticket is a net deletion.

## How I proved it
- `sh scripts/gates.sh`: `gate: no comments`, `gate: tests` (178 tests), `gates: ok`.
- Replaced the old "files to inbox" test with one asserting the route 404s and the inbox folder
  is never created (fails without the change — it used to assert 201 and a written file).
- Added a test that a hand-dropped inbox file still shows as a numberless idea and its detail
  panel opens (step 3).
- Added an assertion to the existing page-content test that `"New ticket"`, `id="newt"`,
  `id="form"` and `openNew` are absent from the served page (step 1, read from markup/script).
- Grepped the whole repo for `fileIdea`/`newt`/`openNew`/`#modal` after the edit: no leftover
  references outside the ticket text itself.

## Seen in a browser vs. read from the code
No browser can start in this sandbox. Everything above, including the three pixel widths
(1440/1100/390) in the done-check, was read from the code, not rendered: the `#acts` row is a
flexbox with `gap`, so removing one child button closes the gap by layout, not by a rule I can
screenshot here. Steps 4 (orchestrator unchanged — confirmed by `git diff --stat orchestrator/`
being empty) and 7 (Merge/Send back/Reject/Preview) were read from the untouched code paths and
covered by the still-passing existing tests; I did not click them in a UI.

## Gate failures
None.

## Bug fix (verifier FAIL, lean)
The verifier found three CSS rules left dead by the form's removal: the `.modal textarea`/
`.modal select` fragments of the combined selector on line 310, and the standalone
`.modal ::placeholder` and `.modal textarea{height:58px;resize:vertical}` rules — none matched by
`#login`, the only element still carrying the `.modal` class, which has a single password
`<input>` and no placeholder text. Deleted the two dead rules and narrowed the combined selector
to `.modal input`. `sh scripts/gates.sh` re-run after the fix: 178/178, `gates: ok`. No behavioral
or rendered-pixel change — confirmed by grepping for the deleted selectors and for `#login`'s
markup, not by a browser render (none available here).
