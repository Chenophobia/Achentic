# ACH-87 build report: security checks

## What changed and why
Every ticket now gets three checks after the project's own: keys, unsafe code, packages. A finding sends it back with file, line
and rule; a check that cannot run blocks it; every push is searched for keys first. New: `orchestrator.mjs security --repo <path>`,
the protected `scripts/security-allow.txt`, security rules for the builder.

## After the rejections
- 1 to 4: red old tests, keys in names, older Biome, missed spellings of input, old package holes, slow files, false alarms.
- 5 to 6: merged ACH-80 (its ticket log kept keys; it no longer does). A redirect to a fixed page of the app blocked a ticket,
  with six smaller false alarms. The redirect rule now asks whether the address is the app's own (`lib/redirect.mjs`); doing
  so showed one miss, a host rewritten on a URL built from a fixed address. Merged ACH-85.

## Removed or simplified
The check lists and project-line runners became one each; one "checked first" list serves three rules; five notes key
patterns, the Biome rule config and my judge line are gone; the redirect logic left `unsafe.mjs`.

## Proof, by done-check line
- 1, 2: `security.test.mjs`: nothing set up in the project, three tries, then blocked. Real Biome 1.8.0 to 2.6.8.
- 3, 4: `keys.test.mjs`; push guard over merges, file names, author and committer; no network, no value in any file.
- 5: `unsafe-code.test.mjs`: found and fine samples, both spellings, and look-alike cases that stay reported.
- 6, 7, 8: real `npm audit` package cases; agent's own allow line; no internet; linter missing.
- 9, times on `examples/tiny-notes-ts` with real Biome 2.6.8 and `npm audit`, three planted runs each:
  keys 9 to 11 ms, unsafe code 107 to 125 ms, packages 508 to 516 ms, all three together 546 to 649 ms; a harmless change 954 ms.
- 10: over Achentic itself: keys 0, unsafe code 0, packages 0.
- Real code: 1395 files of 10 packages, 4 findings (8 before the last fix, the difference was Hono's trailing-slash code).

## Gate results
Gates quick green, and every test file covering the change and the merges. New tests were red first. All tests run at GitHub.

## Behaviour the owner may notice
- A ticket changing packages on yarn, pnpm or bun, or with no lockfile, is blocked; so is Biome older than 1.8.
- The reruns right at a merge run gates and the project's check only.

## Not verified
A run with real agents; a real push stopped by the guard; `npm audit` truly offline. A check counts when it is there, not
only when it guards that use. Parameter destructuring and a framework's bare `redirect()` are not seen.
