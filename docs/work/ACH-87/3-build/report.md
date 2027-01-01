# ACH-87 build report: security checks

## What changed and why
Every ticket now gets three checks after the project's own: keys, unsafe code, packages. A finding sends it back with file, line
and rule; a check that cannot run blocks it; every push is searched for keys first. New: `orchestrator.mjs security --repo <path>`,
the protected `scripts/security-allow.txt`, security rules for the builder.
## After the rejections
- 1 to 5: red old tests, keys in names, older Biome, missed spellings of input, old package holes, slow files, false alarms.
- 6: a redirect to a fixed page of the app blocked a ticket, with six smaller false alarms, and the times were missing here.
  The redirect rule now asks whether the address is the app's own (`lib/redirect.mjs`). Merged ACH-80 and ACH-85.
- Done-check 5's new limit: the builder is now told the accepted forms of each rule that fired, and the README lists the same
  words (a test keeps them in step). The old advice "do not work around it" is gone.
- Since unfound code is now a fault: destructured request fields, bare `redirect()` and `location =`, inline `require`,
  TypeORM query objects, string timers and `srcdoc` are found.

## Removed or simplified
The check lists and project-line runners became one each; one "checked first" list serves three rules; five notes key
patterns, the Biome rule config and my judge line are gone; the redirect logic left `unsafe.mjs`.
## Proof, by done-check line
- 1, 2: `security.test.mjs`: nothing set up in the project, three tries, then blocked. Real Biome 1.8.0 to 2.6.8.
- 3, 4: `keys.test.mjs`; push guard over merges, file names, author and committer; no network, no value in any file.
- 5: `unsafe-code.test.mjs` (found, fine, look-alikes); `accepted-forms.test.mjs`: every form named to the builder passes.
- 6, 7, 8: real `npm audit` package cases; agent's own allow line; no internet; linter missing.
- 9, times on `examples/tiny-notes-ts` with real Biome 2.6.8 and `npm audit`, three planted runs, busy machine:
  keys 15 to 22 ms, unsafe code 204 to 219 ms, packages 967 to 1122 ms, all three together 984 to 1205 ms; harmless 1164 ms.
- 10: over Achentic itself: keys 0, unsafe code 0, packages 0.
- Real code: 1395 files of 10 packages, 4 findings (8 before; the difference is Hono's trailing-slash code).

## Gate results
Gates quick green; 448 tests in the files covering the change and merges, plus the 51 new rule and key tests. Tests were red
first. All tests run at GitHub.

## Behaviour the owner may notice
- A ticket changing packages on yarn, pnpm or bun, or with no lockfile, is blocked; so is Biome older than 1.8.

## Not verified
Real agents; a real push stopped by the guard; `npm audit` truly offline. A check counts when it is there, not only when it
guards that use. Not seen: input passed between functions or files, link addresses (`a.href`).
