# ACH-3 design

## What I found

`template/biome.json` only lints `src/**`, `test/**` and `*.json`, so `template/scripts/check-docs.mjs`
has never been linted. `learn-japanese-anki` lints its `scripts/**` too and its copy of the same
script, after PR 5 (commit 617e566 on its main, read from the checkout at `~/work/learn-japanese-anki`),
fixes exactly the three failures the ticket names: an assignment inside an expression in `paragraphs()`,
`checkProse()` over the cognitive-complexity limit, and formatting. Content and behaviour are unchanged;
I confirmed the standard's data is deep-equal before and after (key order and all), and that the two
check-docs.mjs files differ only in line-wrapping and the `checkProse` → `checkWords` + `checkLengths`
split. `scripts/docs-standard.json` is already content-identical between the two repos; it only needed
Biome's own formatter run over it (no behaviour change), since it was never reformatted once `scripts/**`
stopped being out of scope.

## Shapes considered

1. Hand-edit `check-docs.mjs` to satisfy Biome myself. Rejected: the ticket already names a copy that a
   real project's Biome ran against and that still passes all 25 of that project's tests; reinventing it
   risks a behaviour drift the ticket does not ask for.
2. Copy the fixed script byte-for-byte from the checkout, and run Biome's formatter once over
   `docs-standard.json` in place (template's own, not a copy) since its content never changed. Chosen:
   smallest change, matches the done-check's byte-identical requirement for the script exactly, and
   needs no new tooling.

## Files touched

- `template/scripts/check-docs.mjs` — replaced with the byte-identical fixed version.
- `template/scripts/docs-standard.json` — reformatted only (Biome's formatter), same data.
- `orchestrator/test/check-docs.test.mjs` — one new test.

## Removed or simplified

`checkProse()`'s inline word/length checks are replaced by two smaller top-level functions
(`checkWords`, `checkLengths`) the fixed copy already uses to clear the complexity gate; nothing else
in this script or its test could shrink further without changing behaviour the ticket does not ask to
change.

## Risks

The new test shells out to `npx @biomejs/biome@<version from template/package.json>`, needing npm
registry access; it reads the version from `package.json` rather than hardcoding it, and gives its own
npm cache directory so it cannot hit a corrupted or root-owned shared cache.
