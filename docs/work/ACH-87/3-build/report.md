# ACH-87 build report: security checks

## What changed and why
Every ticket now gets three checks after the project's own: keys, unsafe code, packages. A finding sends it back with file, line
and rule; a check that cannot run blocks it; every push is searched for keys first. New: `orchestrator.mjs security --repo <path>`,
the protected `scripts/security-allow.txt`, security rules for the builder.

## After the rejections
- 1 to 3: red old tests, key in a file name, older Biome, input taken whole, old package holes, slow files, checked redirects.
- 4: `window.location.…` and other dotted or destructured reads were not seen, because any match after a dot was dropped.
  Correct checked code still stopped tickets; a key as the author's name was pushed; the README overstated the reruns.
- Found while fixing: wider input made the page's own address a false redirect in `next-auth`; my own first version of
  "compared with fixed text" accepted an unrelated use.
- Merged ACH-79: the writer now commits after the judge, so keys are searched again then. Its judge text replaces my line.
- Merged ACH-80: its ticket log kept keys as written; it no longer does. A finding after the writer is now logged there too.

## Removed or simplified
The check lists and project-line runners became one each; one "checked first" list serves three rules; five notes key
patterns, the Biome rule config, an unused import and my judge line are gone.

## Proof, by done-check line
- 1, 2: `security.test.mjs`: nothing set up in the project, three tries, then blocked. Real Biome 1.8.0 to 2.6.8: harmless passes.
- 3, 4: `keys.test.mjs`; push guard over merges, file names, author and committer; no network, no value in any file.
- 5: `unsafe-code.test.mjs`: found and fine samples, both spellings, and "only looks like a check" cases that stay found.
- 6, 7, 8: real `npm audit` package cases; agent's own allow line; no internet; linter missing.
- 9: long and made-up files under 1 s; 496 code files of 8 packages in about 1 s, slowest 0.1 s, no new finding.
- 10: over Achentic itself: keys 0, unsafe code 0, packages 0, in 1.6 s.

## Gate results
Green after the last merge: 491 tests in the files covering the change and the merge, gates quick. New tests were red first.
All tests run at GitHub.

## Behaviour the owner may notice
- A ticket changing packages on yarn, pnpm or bun, or with no lockfile, is blocked; so is Biome older than 1.8.
- The reruns right at a merge run gates and the project's check only.

## Not verified
A run with real agents and the new judge; a real push stopped by the guard; `npm audit` truly offline. A check counts when
it is there, not only when it guards that use. Parameter destructuring and a framework's bare `redirect()` are not seen.
