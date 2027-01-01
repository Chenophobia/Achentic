# ACH-87 build report: security checks

## What changed and why
Every ticket now gets three checks after the project's own: keys, unsafe code, packages. A finding sends it back with file, line
and rule; a check that cannot run blocks it; every push is searched for keys first. New: `orchestrator.mjs security --repo <path>`,
the protected `scripts/security-allow.txt`, security rules for the builder, simple attacks for the judge.

## After the rejections
- First: 12 old tests red, a key as a file name pushed, two key lists, a lowercase `location:` header missed.
- Second: older Biome blocked harmless changes; commands and queries taken whole from input passed; old package holes stopped
  tickets; large files took minutes.
- Third: long texts and comments were still quadratic (three patterns and the newline scan); a redirect the code had checked
  was reported, because the rule followed the name back to the request. Found while reproducing: input in a template over
  many lines was missed, and `sql = sql + "…"` was a false alarm that grew slower with each line.

## Removed or simplified
Three copies of the check list and two ways of running a project line became one each; five notes key patterns, the Biome rule
config, its JSON reading and an unused import are gone.

## Proof, by done-check line
- 1, 2: `security.test.mjs`: nothing set up in the project, three tries, then blocked. Real Biome 1.8.0 to 2.6.8: harmless passes.
- 3, 4: `keys.test.mjs`: 32 forms found, 22 harmless texts left alone; push guard, file names, no network, no value in any file.
- 5: `unsafe-code.test.mjs`: found and fine samples, checked redirects, long texts and comments, templates.
- 6, 7, 8: real `npm audit` package cases; agent's own allow line, no internet, linter missing or passing over a file.
- 9: example project 1.8 to 2.2 s. Made-up files of 100 to 400 KB: under 0.7 s for the code rules, under 0.2 s for keys.
  All 200 code files of `parse-server` 9.12.0: 1.9 s code, 1.4 s keys.
- 10: over Achentic itself: keys 0, unsafe code 0, packages 0, in 6.6 s.

## Gate results
Green: `keys`, `unsafe-code`, `security`, `shareable`, `check`, `check-request`, `log` (76), `notes`, `orchestrator`, `docs`,
`billed-models` (87), gates quick. Tests were red first. All tests run at GitHub, as the ticket now says.

## Behaviour the owner may notice
- A ticket that changes packages on yarn, pnpm or bun, or with no lockfile, is blocked; so is Biome older than 1.8.
- A folder below the root that names Biome with nothing installed is read by Achentic's own rules only, and the output says so.

## Not verified
Real agents; a real push stopped by the guard; `npm audit` truly offline; the judge's 22-package scan. A redirect check counts
when it is there, not only when it guards that path. Something called `client` that is no database would be flagged.
