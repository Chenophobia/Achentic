# ACH-42 report

## What changed and why

`CdpSession.evalExpr` in `tools/verify/lib/cdp.mjs` (and its two byte-identical copies in
`examples/tiny-notes` and `examples/tiny-notes-ts`) asked Chrome for `returnByValue: true`.
V8 serializes an object by its own enumerable properties; `DOMRect`, `Element`, `Map`, `Set`
and `CSSStyleDeclaration` keep their data behind prototype getters or internal slots, so each
one arrives as `{}` with no error — a comparison against it is then silently and permanently
false. `evalExpr` now wraps the expression it sends in a small guard (`__acGuard`, added to all
three files, word-for-word identical) that walks the resolved value, at any depth inside a list
or object, before Chrome serializes it, and throws naming the kind, the path, and what to
return instead (its numbers, or a rectangle's `toJSON()`). The awaited value is checked, so a
promise is judged by what it gives, per the ticket.

## What I removed or simplified

Nothing in the helper was surplus; the bug was a missing check. Design doc has the full note.

## How I proved it

- `sh scripts/gates.sh`: 436 tests, all passing, including the new
  `mission-control/test/verify-guard.test.mjs`, which fails if any of the three copies is
  missing the guard or words its refusal differently (verified by hand: mutating one copy's
  wording made the test fail with a diff, then reverted it).
- A real headless browser, via `.verify-evidence/check-request` (4 requests used of 6 allowed):
  1. `guard` against the **old** helper (cdp.mjs reverted via `git stash`, flows.mjs kept):
     failed exactly as the ticket predicts — `getBoundingClientRect()` "found no error came
     back, a value did".
  2. `guard` against the fixed helper: failed on a bug in my own flow (`expect()` uses `===`,
     so two different array/object instances never match) — not the guard; fixed by comparing
     `JSON.stringify(...)` instead of the raw list/object.
  3. `guard` again: `PASS` at all three widths — the five refused kinds (rectangle at the top
     level, nested in an object, nested in a list, an element, a Map, a Set, a computed style,
     and a promise resolving to an element), and the eight pass-through shapes (number, text,
     true, false, null, a list, a plain object, `toJSON()`, and a click giving `undefined`).
  4. `all`: 46 flow runs, all `PASS` — every flow that passed before still passes, with no
     assertion changed to make it do so.

## What I could not verify

- Items 5 and 6 of the done-check (the gate test catching a worded-differently copy, and the
  two-sentence addition to `docs/09-declaring-a-check.md`) are read by eye and by the gate test
  above; there is no browser check for prose.
- The two example apps' own `tools/verify/drive.mjs` were not run — the ticket says they are
  run by hand after the merge, and this project's check does not run them.
- `undefined` and `NaN` are left exactly as they arrived before this ticket, on purpose, per the
  ticket's Known section — not re-verified beyond the `undefined`-from-a-click case the new flow
  covers.
