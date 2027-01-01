# ACH-87 build report: security checks

## What changed and why
Every ticket now gets three checks after the project's own: keys, unsafe code, packages. A finding sends it back with file, line
and rule; a check that cannot run blocks it; every push is searched for keys first. New: `orchestrator.mjs security --repo <path>`,
the protected `scripts/security-allow.txt`, security rules for the builder. A small set of rules can not find everything, so
the judge still looks at every change for security.

## Since the last verdict
Judged commit: 600fa48.
- Mission control showed the builder while the judge worked: the passed security line no longer moves the stage. Test added;
  on a real run and server it said `Build` with the judged code and says `Test` now.
- Large files with markup took four times as long at twice the size: a value now ends at its quote or brace, or where an
  element closes that it did not open. Tests added. The verdict's files at 160 KB: 24 and 22 ms; a 300 KB drawing, one line changed: 72 ms.
- The same elsewhere (long chains, self-built variables, values passed on, a large query or page used in many places, many
  findings in one expression): read once, or only near the name. Tests added. Only made-up files with thousands of chained
  calls, chained assignments or separately followed variables still take longer than in step with their size.
- The crash course picture shows the checks. Same findings as the judged code on 1364 real files; 57 tests in the security files.
## Removed or simplified
The check lists and project-line runners became one each; one "checked first" list serves three rules; key search is one pass
with no file-type special case; five notes key patterns, the Biome rule config and my judge line are gone.

## Proof, by done-check line
- 1, 2: `security.test.mjs`: nothing set up in the project, three tries, then blocked. Real Biome 1.8.0 to 2.6.8.
- 3, 4: `keys.test.mjs`; push guard over merges, file names, author and committer; no network, no value in any file.
- 5: `unsafe-code.test.mjs` (found, fine, look-alikes), `accepted-forms.test.mjs`: every form named to the builder passes.
- 6, 7, 8: real `npm audit` package cases; agent's own allow line; no internet; linter missing.
- 9, times on `examples/tiny-notes-ts` with real Biome 2.6.8 and `npm audit`, busy machine: keys 15 to 22 ms, unsafe code 204 to
  219 ms, packages 967 to 1122 ms, all three together 984 to 1205 ms. Made-up 200 KB files: long text and markup under
  0.1 s, thousands of followed values about 2 s.
- 10: over Achentic itself: keys 0, unsafe code 0, packages 0.
- Real code: 2337 files of 10 published packages, no new finding in code or keys in an earlier round.

## Gate results
Gates quick green, the tests covering the change pass, the orchestrator's check passed 41 of 41 flows.
## Behaviour the owner may notice
- A ticket changing packages on yarn, pnpm or bun, or with no lockfile, is blocked; so is Biome older than 1.8.
## Not verified
Real agents; mission control in a browser; a real push stopped by the guard; `npm audit` truly offline; the rules on the owner's other projects.
