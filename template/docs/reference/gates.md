---
type: reference
title: Gates
sources:
  - scripts/gates.sh
  - scripts/no-comments.sh
  - scripts/check-docs.mjs
  - biome.json
  - tsconfig.json
  - knip.json
---

# Gates

`scripts/gates.sh` runs these in order and stops at the first failure.

| Gate | Tool | Fails on |
| --- | --- | --- |
| Typecheck | `tsc --noEmit`, strict settings in `tsconfig.json` | Any type error, unused local or parameter, unchecked index access |
| Lint and format | Biome | Explicit `any`, non-null `!`, any `as` except `as const`, an unawaited promise, a nested ternary, `@ts-ignore`, high complexity, unformatted code |
| No comments | `scripts/no-comments.sh` | Any comment in a TypeScript or JavaScript file, including suppression comments |
| External data | one `grep` in `scripts/gates.sh` | `JSON.parse(` or `.json()` on a line that does not declare `: unknown =` |
| Dead code | knip | Unused files, exports, dependencies |
| Duplication | jscpd | Any copied block of six or more lines |
| Tests | `node --test` | A failing test |

## Documentation check

`npm run docs` runs `scripts/check-docs.mjs`. It is separate from the gates because the documentation writer runs after them.

| Check | Fails on |
| --- | --- |
| Tree | A required page that is missing, or a Markdown file outside the tree |
| Sections | A page whose H2 headings differ from the list for its type |
| Front matter | A page under `docs/` without `type`, `title` or `sources`, or a source path that does not exist |
| Links | A relative link or anchor that goes nowhere, or a page the index does not list |
| Commands | A code block opened with `sh check` that exits non-zero |
| Writing | A listed word, a sentence or paragraph over the limit, a heading rule, a code block without a language |

## Pinned versions

- `noUnsafeTypeAssertion` and `noFloatingPromises` are in Biome's nursery group at 2.6.8. Recheck them when Biome is upgraded.
- TypeScript is pinned to 6.x, because knip 5 does not accept TypeScript 7 as a peer.
- Node runs TypeScript directly with `--experimental-strip-types`, from Node 22.6. There is no build step.
