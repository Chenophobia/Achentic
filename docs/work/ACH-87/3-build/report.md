# ACH-87 build report: security checks

## What changed and why
Every ticket now gets three checks after the project's own: keys, unsafe code, packages. A finding sends it back with file, line
and rule; a check that cannot run blocks it; every push is searched for keys first. New: `orchestrator.mjs security --repo <path>`,
the protected `scripts/security-allow.txt`, security rules for the builder, simple attacks for the judge. Master (ACH-81) is
merged in and its new push goes through the guard. Its `sensors/lib/keys.mjs` stays: a smaller key list that refuses notes.

## Removed or simplified
Three copies of the check list became one (`ownChecks`), and the two ways of running a project line became one (`projectLine`).

## Proof, by done-check line
- 1, 2: `security.test.mjs`, "one planted mistake of each kind": nothing set up in the project, three tries, then blocked.
- 3: `keys.test.mjs`: 32 forms found, 19 harmless texts left alone.
- 4: push guard, "value is in no file" and "no connection, no program but git" tests.
- 5: `unsafe-code.test.mjs` (found and fine examples per rule) and the two linter tests.
- 6, 7, 8: old and new hole, unchanged packages, agent's own allow line, no internet, linter missing.
- 9: 972, 621 and 680 ms on a copy of `examples/tiny-notes-ts` (real Biome 2.6.8, real `npm audit`).
- 10: the command test. Over Achentic itself: keys 0, unsafe code 0, packages 0, in 1.9 s. Its private file went to the temp
  folder and was removed with the other leftovers; running the command outside the sandbox puts one under `~/.achentic/`.

Output for the planted mistakes on that example (three lines per kind of package hole):
`keys/github in src/planted-key.ts:2`, `unsafe/input-as-code` and `biome/noGlobalEval in src/planted-code.ts:2`,
`packages/GHSA-35jh-r3h4-6jhm`, `-p6mc-m468-83gw`, `-r5fr-rjxr-66jc in package-lock.json:920`. The key's value: nowhere.

## Gate failures
None in what ran. After the merge: `security` with `notes` 49, `release` 65, `decisions` 15, gates quick. Before it: `keys` 3,
`unsafe-code` 5, `ship` 51, `publish` 15, `check`, `check-request`, `shareable` 18, `guides` 2. The full round is left to the run.

## Behaviour the owner may notice
- A ticket that changes packages in a project on yarn, pnpm or bun, or with no lockfile, is now blocked (line 8).
- A folder below the root that names Biome with nothing installed is read by Achentic's own rules only, and the output says so.
- No gate, CI, `CLAUDE.md`, `.claude/` or `package.json` script has to change.

## Not verified
A run with real agents; a real push to GitHub stopped by the guard; `npm audit` truly offline; how often the rules are wrong
on the owner's other projects; input passed between functions or files (not followed by design). I wrote the last tests, the
docs and the linter-folder fix myself; their only independent review is the run's verifier.
