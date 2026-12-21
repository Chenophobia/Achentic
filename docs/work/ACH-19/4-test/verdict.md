No stray processes. I only ran `gates.sh` (completed) and read-only commands. Here is my verdict.

---

# ACH-19 verifier report — a project's name is not cut short in the Done chamber

## What I ran
- `sh scripts/gates.sh` → **gates: ok**, 267/267 tests pass.
- Read `.verify-evidence/orchestrator-check.txt`: `node tools/verify/drive.mjs all` → **33/33 flows passed, exit 0**, including `done-1440`, `done-1100`, `done-390`.
- Read the diff (`mission-control/public/index.html`, `tools/verify/drive.mjs`, `tools/verify/flows.mjs`), the design note, the build report, and the ticket.
- Could not run the browser check myself (headless Chrome is blocked in the sandbox, as expected); relied on the orchestrator's out-of-sandbox run per the brief.

## What the change does
CSS only, plus test coverage. `.dhead` becomes `flex-wrap:wrap`; `.dnm` loses `white-space:nowrap;overflow:hidden;text-overflow:ellipsis` (replaced by `overflow-wrap:anywhere`) and gains a `title` with the full name; `.dfig` gains `margin-left:auto`. Flex line-breaking now puts the count·cost on the name's row when it fits and on its own row when it does not, so the name is never squeezed to an ellipsis. The code matches both notes exactly (flex-wrap, the three CSS edits, the `title`, the `margin-left:auto`, the new `done`-flow assertions, and the `setRemoteName` ctx addition).

## What I found
- **The done flow proves the done-checks at the right widths.** `done` runs at all of 1440/1100/390 (`WIDTHS`). Panel-closed name/tooltip/figure/no-overflow is asserted at every width; the panel-open re-check is gated `if (width !== 390)`, i.e. only 1440 and 1100 — matching done-check 1 exactly. All passed in the orchestrator run.
- **Fixture isolation is sound.** Each `runOne(slug,width)` makes a fresh `mkdtemp` root and `buildDemoHome`, so `setRemoteName` rewrites a per-run temp git remote; the 40-char rename cannot leak into the other two `done` widths or any other flow. The passing of all three `done` widths (each finds "Learn-Japanese-Anki" before renaming) confirms this empirically.
- **Subtracts before adding.** The truncation rule (3 properties) is deleted, not conditionalised; the fix reuses the platform's own line-breaking rather than re-implementing a JS text-measure. No near-duplicate added; `doneNameGeometry` is a single shared helper. No dead code left.
- **Typing/escape hatches:** none. Plain `.mjs`/HTML, no `any`, no assertions, no ts-ignore.

## Two notes (neither a FAIL)
1. **One comment line was added** — to the `ctx` documentation block at the top of `tools/verify/flows.mjs`, describing the new `setRemoteName`. The repo's no-comments gate deliberately scans only `orchestrator sensors intake mission-control`; `tools/` is excluded and `flows.mjs` is comment-documented by design, so this extends existing documentation rather than violating the repo's standard. No comment was added to any gated code, to the `index.html` JS line, or to `drive.mjs`.
2. **"Shows the whole name" is proven by construction, not by pixels.** The test asserts full text in the DOM + tooltip + nothing overflowing the chamber; visual wholeness then follows from `.dnm` no longer having any clip CSS. The report acknowledges it does not separately assert wrap-vs-ellipsis for the 40-char case (the done-check accepts either). Reasonable and disclosed.

## What I could not check
The actual rendered pixels at the three widths (sandbox blocks Chrome). The orchestrator's run exercises the new assertions for real and passed.

CHECK done-check 1: PASS - `done` flow asserts the full "Learn-Japanese-Anki" heading panel-closed at 1440/1100/390 and panel-open at 1440/1100, all green in the orchestrator run.
CHECK done-check 2: PASS - the flow asserts `dfig` visible and containing "finished" in each closed case and each panel-open case, all green.
CHECK done-check 3: PASS - a 40-char no-space name is driven via `setRemoteName` and asserted whole in DOM, whole in tooltip, and not overflowing the chamber, green at every width.
CHECK done-check 4: PASS - CSS change touches only `.dhead/.dnm/.dfig`; the existing bars and "+N earlier" assertions still pass unchanged.
CHECK typing: PASS - plain JS/HTML diff adds no `any`, no non-null assertion, no type assertion, no ts-ignore/expect-error.
CHECK comments: PASS - no comment added to any gated code; the one added line extends `flows.mjs`'s existing ctx doc block in the `tools/` area the no-comments gate deliberately excludes.
CHECK subtract: PASS - the `.dnm` nowrap/overflow/ellipsis truncation rule is removed and replaced by platform line-breaking rather than a new JS measure.
CHECK lean: PASS - no near-duplicate added, `doneNameGeometry` is a single shared helper, and no code is left dead by the change.
CHECK notes: PASS - the design note and build report describe the actual CSS edits, flow additions, and `setRemoteName` ctx exactly.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
