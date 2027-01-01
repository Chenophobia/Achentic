# ACH-87 build report: security checks

## What changed and why
Every ticket now gets three checks after the project's own: keys, unsafe code, packages. A finding sends it back with file, line
and rule; a check that cannot run blocks it; every push is searched for keys first. New: `orchestrator.mjs security --repo <path>`,
the protected `scripts/security-allow.txt`, security rules for the builder, simple attacks for the judge.

## After the failed verdict
- 12 old tests were red. One expected list lacked the new step; two fixtures copied `template/`, which names Biome, with nothing
  installed. They now share `test/uninstalled.mjs`; the check is as strict as before. Missed because I ran only files I had
  picked by name, not every file that runs the pipeline.
- A key as a file name was pushed: only contents and messages were searched. New names (empty and renamed too) are now searched.
- Two key lists: the notes guard now uses the shared one and keeps only looser shapes of its own. It refuses more than before.
- A lowercase `location:` header was missed. In the same rule, `searchParams.set("location", …)` was a false alarm.

## Removed or simplified
Three copies of the check list became one, two ways of running a project line became one, five notes key patterns are gone.
## Proof, by done-check line
- 1, 2: `security.test.mjs`, "one planted mistake of each kind": nothing set up in the project, three tries, then blocked.
- 3: `keys.test.mjs`: 32 forms found by both guards, 19 harmless texts left alone by the ticket check.
- 4: push guard, file names, "value is in no file" and "no connection, no program but git" tests.
- 5: `unsafe-code.test.mjs` (found and fine examples per rule) and the two linter tests.
- 6, 7, 8: old and new hole, unchanged packages, agent's own allow line, no internet, linter missing.
- 9: 972, 621 and 680 ms on a copy of `examples/tiny-notes-ts` (real Biome 2.6.8, real `npm audit`).
- 10: over Achentic itself: keys 0, unsafe code 0, packages 0. A scan of the whole history (140 commits) hits 7 lines, all
  made-up test values; they are already on GitHub and stop no push.

## Gate results
Green after the fix: `orchestrator` 33, `billed-models` 8, `docs` 7, `notes` 39, `keys`, `unsafe-code`, `security` 20, `ship` 51,
`publish` 15, `release` 65, `decisions` 15, gates quick. The new tests were committed red first. The full round is left to the
run, as its watcher asked; the verdict's round found no other failure.

## Behaviour the owner may notice
- A ticket that changes packages in a project on yarn, pnpm or bun, or with no lockfile, is now blocked.
- A folder below the root that names Biome with nothing installed is read by Achentic's own rules only, and the output says so.

## Not verified
Real agents; a real push to GitHub stopped by the guard; `npm audit` truly offline; how often the rules are wrong on other
projects; input passed between functions or files (not followed by design).
