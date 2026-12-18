# App template

Starting point for a new app that agents will build. TypeScript strict, six deterministic gates, GitHub Actions CI, agent rules.

## Use

1. Copy this folder into a new repository (including `.github/`, `.claude/` and `CLAUDE.md`).
2. Inside the new repo, install the plugins for it: `claude plugin install pstack@cursor-plugins --scope project` and `claude plugin install mattpocock-skills@claude-plugins-official --scope project`. Copying `.claude/settings.json` is not enough; without this step `/pstack:poteto-mode` is an unknown command.
3. `npm ci`
4. `npm run gates` — must print `gates: ok`.
5. Replace `src/` and `test/` with the real app. Keep the configuration.
6. In Claude Code, inside the repo: `/pstack:create-verification-skill`. pstack runs at its default model choices; run `/pstack:setup-pstack` only if you want to reduce usage.
7. On GitHub: protect the default branch and require the `gates` check. Create the label `agent`; the issue form in `.github/ISSUE_TEMPLATE/` uses it.

## Gates

`scripts/gates.sh` runs these in order and stops at the first failure.

| Gate | Tool | Fails on |
|---|---|---|
| Typecheck | `tsc --noEmit`, strict settings in `tsconfig.json` | Any type error, unused local or parameter, unchecked index access |
| Lint and format | Biome | Explicit `any`, non-null `!`, any `as` except `as const`, an unawaited promise, a nested ternary, `@ts-ignore`, high complexity, unformatted code |
| No comments | `scripts/no-comments.sh` | Any comment in a TypeScript or JavaScript file. No exceptions |
| External data | one `grep` in `scripts/gates.sh` | `JSON.parse(` or `.json()` on a line that does not declare `: unknown =` |
| Dead code | knip | Unused files, exports, dependencies |
| Duplication | jscpd | Any copied block of 6+ lines |
| Tests | `node --test` | A failing test |

Each gate was checked against a seeded bad change on 2026-11-22: explicit `any`, a type error, a stray comment, an unused export, a duplicated function and a failing test each made `npm run gates` exit non-zero.

## Notes

- The type rules come from pstack's `typescript-best-practices` skill. Two of the Biome rules that enforce them, `noUnsafeTypeAssertion` and `noFloatingPromises`, are in Biome's nursery group at 2.6.8: recheck them when Biome is upgraded.
- TypeScript is pinned to 6.x: knip 5 does not accept TypeScript 7 as a peer.
- Runs TypeScript directly with Node's type stripping (`--experimental-strip-types`, Node 22.6+). No build step.
- The no-comments gate parses every tracked or new `.ts`, `.tsx`, `.js`, `.mjs` and `.cjs` file with TypeScript's parser, so it sees comments inside types and JSX and ignores `//` inside strings. Suppression comments count as comments: there is no way to switch a rule off for one line.
