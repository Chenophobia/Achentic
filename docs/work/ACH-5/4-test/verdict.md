Verification complete. The working tree is untouched, I started no processes that outlived their runs, and there is no `drive.mjs` to run browser flows (the orchestrator's drive runs after me).

---

# Independent verdict — ACH-5

## What I ran
- `sh scripts/gates.sh` → **green, exit 0, 164 tests pass, 0 fail**.
- Read the diff (`master...agent/ACH-5`): two one-line edits to `mission-control/public/index.html`, plus the new `test/support/dom.mjs`, new `test/project-choice.test.mjs`, one new case in `mission-control.test.mjs`, and the harness extraction out of `notice.test.mjs`.
- Traced the page's init order in `index.html` (hash read → synchronous `renderAll()` → async `refresh()` that alone sets `S.loaded=true`).
- Independent HTTP smoke: started `createMissionControl` programmatically on port 4510 against the two-project demo fixture (`learn-japanese`, `achentic-tools`), fetched `/` and `/api/overview`. Confirmed the served page carries `#books,#overview{position:fixed;top:calc(var(--top) + var(--tabsh));z-index:16}` (no `top:0`) and the guard `if (S.app && S.loaded && !S.apps.some(...))`, and `/api/overview` lists both projects. Server closed itself.
- Grepped the new JS files for comments: none.

## What I found
- **The root-cause fix is sound.** The first synchronous `renderAll()` ran `renderTabs()`'s guard while `S.apps` was still `[]`, wiping the hash-named project. Gating that clear on `S.loaded` fixes it exactly: `S.loaded` is set only inside `refresh()`'s success path, so a slow or failing first fetch can no longer forget the choice. `project-choice.test.mjs` drives the page's *real* `renderTabs()` through the real init order (hash before any list, then the list arriving) and proves both the match case stays and the ghost case falls back to All only after the list answers. It is a true behavior test, not a copy of the logic.
- **The CSS fix is confined.** The only CSS change is inside the `@media (max-width:820px)` block; the diff touches nothing outside it, so done-check 5 (nothing changes at 1440/1100px) holds by construction.
- **Subtract-before-add is real.** The ~95-line fake-DOM harness was removed from `notice.test.mjs` and moved verbatim to `test/support/dom.mjs`, now imported by both test files. No near-duplicate remains; knip/gates would flag an unused export and did not.
- **Notes match the code.** Design note and build report describe the two edits, the `S.loaded` gating, the overlay repositioning and the harness extraction accurately. The report is honest that every browser-interaction done-check was read from code, not seen in a browser.
- **No escape hatches.** All changes are plain `.mjs`/CSS; no `any`, non-null assertions, `ts-ignore`, or unsound casts (not a TypeScript repo).

## What I could not check
Every numbered done-check is a browser/visual observation (tab marking, overlay position at specific pixel widths, close buttons). Headless Chrome cannot start in this sandbox and **no `tools/verify/drive.mjs` exists**, so there are no HTTP-only flows to drive and no `.verify-evidence/orchestrator-drive.txt` yet. The underlying state logic for checks 1–3 is proven by the passing `project-choice.test.mjs` run; the CSS for check 4 and the no-change for check 5 are proven by the served-page text and the confined diff. The actual rendered appearance rests on the orchestrator's later browser drive.

CHECK done-check 1: N/A - the click-then-reload tab/chamber state is browser-only and cannot be driven in this sandbox, though the hash-survival logic it depends on is proven by project-choice.test.mjs.
CHECK done-check 2: N/A - Overview-open-across-reload is browser-only; the init reads `/overview` from the hash and `writeHash` re-writes it, but I did not see it render.
CHECK done-check 3: N/A - the "shows All only after the list arrives" behavior is proven as state by project-choice.test.mjs, but I could not watch it on a running browser.
CHECK done-check 4: N/A - the top-bar-above-overlay position at 390/820px is browser-only; the served CSS (`top:calc(var(--top) + var(--tabsh))`, not `top:0`) that produces it is confirmed.
CHECK done-check 5: N/A - no-change at 1440/1100px is browser-only, but the diff confines every change to the `max-width:820px` block, so wider widths are untouched.
CHECK typing: PASS - the change is plain JS/CSS and adds no `any`, non-null assertion, unsound cast, or ts-ignore/ts-expect-error.
CHECK comments: PASS - the index.html edits and the new JS files (dom.mjs, project-choice.test.mjs) add no code comments.
CHECK subtract: PASS - the duplicated ~95-line fake-DOM harness was removed from notice.test.mjs and shared via test/support/dom.mjs before the new test reused it.
CHECK lean: PASS - no near-duplicate was added, the shared harness is imported by two files, and gates (knip/jscpd) pass with no dead export or copy-paste.
CHECK notes: PASS - the design note and build report describe the `S.loaded` gating, the overlay repositioning and the harness extraction as the code actually does them.
CHECK docs: N/A - the repository has no scripts/docs-standard.json and the change touches no README.md, CHANGELOG.md or docs/ page outside docs/work/.

VERDICT: PASS+NOTES
