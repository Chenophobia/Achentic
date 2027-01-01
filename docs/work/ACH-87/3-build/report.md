# ACH-87 build report: security checks

## What changed and why
Every ticket now gets three checks after the project's own: keys, unsafe code, packages. A finding sends it back with file, line
and rule; a check that cannot run blocks it; every push is searched for keys first. New: `orchestrator.mjs security --repo <path>`,
the protected `scripts/security-allow.txt`, security rules for the builder, simple attacks for the judge.

## After the failed verdicts
- First: 12 old tests red, a key as a file name pushed, two key lists, a lowercase `location:` header missed.
- Older Biome blocked harmless changes: our config used words it does not know. The check now asks in a way 1.8 and newer answer.
- `execSync(req.body.command)` and `db.query(req.body.sql)` passed: only glued text counted. Also `c.req.query()` (Hono).
- Old package holes stopped tickets: renamed folder, first lockfile, an untouched fixture without a lockfile.
- A 1 MB file took minutes (bracket rescans): 156 s, now 0.35 s. A UUID beside `tokenId` was a key. CR-only files misnumbered.

## Removed or simplified
Three copies of the check list and two ways of running a project line became one each; five notes key patterns, the Biome rule
config, its JSON reading and an unused import are gone.

## Proof, by done-check line
- 1, 2: `security.test.mjs`: nothing set up in the project, three tries, then blocked. Real Biome 1.8.0 to 2.6.8: harmless passes.
- 3, 4: `keys.test.mjs`: 32 forms found, 22 harmless texts left alone; push guard, file names, no network, no value in any file.
- 5: `unsafe-code.test.mjs`; on the example with real Biome, every command and query sample of the verdict was found.
- 6: real `npm audit`: renamed folder, first lockfile and fixture pass with notes; a new bad package still stops.
- 7, 8: agent's own allow line, no internet, linter missing or passing over a file.
- 9: on a copy of `examples/tiny-notes-ts`, 1.8 to 2.2 s, on a busy machine.
- 10: over Achentic itself: keys 0, unsafe code 0, packages 0. The whole history hits 7 made-up test values, already on GitHub.

## Gate results
Green: `keys`, `unsafe-code`, `security`, `shareable`, `docs`, `billed-models` (44 together), `orchestrator`, `notes`, `queue`
(88), `stop` (58), gates quick; after the last two small rule changes the new files again (27). Tests were red first. The full
round is left to the run, as its watcher asked.

## Behaviour the owner may notice
- A ticket that changes packages on yarn, pnpm or bun, or with no lockfile, is blocked; so is Biome older than 1.8.
- A folder below the root that names Biome with nothing installed is read by Achentic's own rules only, and the output says so.

## Not verified
Real agents; a real push stopped by the guard; `npm audit` truly offline; Biome 1.6 and 1.7; input passed between functions or
files (not followed by design). False alarms on other projects: something called `client` that is no database would be flagged.
