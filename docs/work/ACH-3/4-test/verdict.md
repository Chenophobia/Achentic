# ACH-3 verifier report

**Goal (restated):** make the template's documentation-check script lint-clean under a project that lints its `scripts/` folder, by adopting learn-japanese-anki's byte-identical fixed copy, so adopting the standard never needs a hand-edited copy of the check.

## What I ran
- `diff template/scripts/check-docs.mjs ~/work/learn-japanese-anki/scripts/check-docs.mjs` → **IDENTICAL**.
- JSON content comparison (sorted-key canonical): `template/scripts/docs-standard.json` is **deep-equal** to both the reference copy and master's version (reformat only, no data change).
- `sh scripts/gates.sh` → **`gates: ok`**, tests **155 pass / 0 fail** (includes the new test, `ok 85`).
- Reproduced the pre-fix failure: ran Biome 2.6.8 `ci` with a widened (`scripts/**`) copy of master's `biome.json` over master's pre-fix `check-docs.mjs` + `docs-standard.json` → **4 errors** (matches the report's "2 lint, 2 format"). The branch's new test runs the same widened-Biome check and passes, so the test genuinely fails without the change.
- Read the diff of `check-docs.mjs`: `checkProse()` is now a two-line composition of new `checkWords()` + `checkLengths()`, and `paragraphs()` no longer assigns inside an expression. No comments (the only `//` hit is inside the `https?:\/\/` regex). `.mjs`/JSON only, so no TS escape hatches.

## What I found
- Code matches the notes. design.md and report.md describe exactly what the diff does: byte-identical script copy, JSON reformat-only, one added test; claims verified independently.
- Subtract/lean is real: the inline word+length logic inside `checkProse` was extracted into two smaller functions (what the complexity gate forced), with no near-duplicate and no dead code left behind. The file is identical to a copy already shipped and passing its home repo's 25 tests.
- `template/biome.json` is untouched, as the ticket requires; the widening lives only in the test's temp copy.

## What I could not check
- No running app and no `tools/verify/drive.mjs`; this is a tooling-only change, so the done-checks are file-identity / Biome-run checks rather than app-driven flows. I verified all three directly.
- The new test shells out to `npx @biomejs/biome@2.6.8`, so it needs npm-registry access to run; it passed here, and the author documents the offline caveat. This is a known fragility, not a defect.

## Checklist
CHECK done-check 1: PASS - `template/scripts/check-docs.mjs` diffs byte-identical to the reference checkout's post-PR-5 copy at commit 617e566.
CHECK done-check 2: PASS - the new test runs Biome `ci` with the template's own settings widened to `scripts/**` over the script and the JSON and exits clean (`ok 85`), and master's pre-fix files produce 4 errors.
CHECK done-check 3: PASS - the suite is 155/155 and the diff adds one test while modifying none of the existing 25.
CHECK typing: PASS - the change touches only `.mjs` and JSON and adds no `any`, non-null `!`, `as`, or ts-ignore/expect-error.
CHECK comments: PASS - no JS comment is added; the sole `//` is inside the URL-detection regex, not a comment.
CHECK subtract: PASS - `checkProse`'s inline word and length logic was removed and split into `checkWords`/`checkLengths`, and `paragraphs()`'s assignment-in-expression was eliminated.
CHECK lean: PASS - the file is identical to an already-shipped copy, with no near-duplicate and no code left dead or unneeded.
CHECK notes: PASS - the design note and build report accurately describe the byte-identical copy, the reformat-only JSON, and the single added test, all independently confirmed.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json` at its root, so no documentation standard or doc-writer note applies.

VERDICT: PASS+NOTES
