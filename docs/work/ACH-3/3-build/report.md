# ACH-3 build report

## What changed and why

`template/scripts/check-docs.mjs` is now byte-identical to the copy on
Chenophobia/Learn-Japanese-Anki's main branch at commit 617e566 (read from the local checkout at
`~/work/learn-japanese-anki`, per the ticket). That copy fixes the three things Biome flags once a
project lints its `scripts/**`: an assignment inside an expression in `paragraphs()`, `checkProse()`
over the cognitive-complexity limit (split into `checkWords` and `checkLengths`), and formatting.
Behaviour is unchanged.

`template/scripts/docs-standard.json` was reformatted with Biome's own formatter (`biome format
--write`, run against a widened copy of the config, then reverted). Its data was already
content-identical to the other repo's copy (checked by canonicalising both as JSON with sorted keys);
only its layout needed to change, since it was never reformatted once `scripts/**` was out of Biome's
scope.

`template/biome.json` is untouched; the ticket forbids editing gate configuration, and widening it
there would be a real project's choice, not the template's.

## Removed or simplified

`checkProse()`'s inline word and sentence checks are now the two smaller functions the fixed copy
already uses. See design.md's "Removed or simplified" for why nothing else in this script or its test
could shrink further without changing behaviour.

## How I proved it

- Reproduced the failure: widened a copy of `template/biome.json` to include `scripts/**` and ran
  `biome ci` against the pre-fix files; 4 errors (2 lint, 2 format). After the fix: 0 errors.
- Added one test to `orchestrator/test/check-docs.test.mjs` that does the same, against a temp copy of
  the template, via `npx @biomejs/biome@<version from template/package.json>`. Stashed the fix and
  reran: the new test fails (1/26), the other 25 pass unchanged. Un-stashed: all 26 pass.
- `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs
  mission-control/test/*.test.mjs`: 155 pass.
- `sh scripts/gates.sh`: green.
- `diff` of `check-docs.mjs` against the other repo's copy: identical. The standard's JSON content
  compared deep-equal (sorted keys) before and after reformatting.

## Gate failures and how I resolved them

None from `scripts/gates.sh`. The local npm cache under `~/.npm` had root-owned files from an earlier
`sudo npm` run on this machine (EPERM on write); worked around it by passing `npx --cache
<tmpdir>`, including inside the new test, so it never touches that shared cache.

## Not verified

I did not confirm Biome's exact output is unaffected by network conditions other than this machine's;
the new test depends on npm registry access, allowed by this sandbox but worth knowing if it ever runs
fully offline. I did not run `template`'s own `sh scripts/gates.sh`, since the template has no
`node_modules` installed and installing one was out of scope for this ticket.
