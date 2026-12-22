I have everything I need. No processes were left running (I only ran foreground tests and reads).

## Verdict: ACH-42 — "No empty measurements"

### What I ran
- `sh scripts/gates.sh` → **436 tests pass, `gates: ok`** (includes the new `mission-control/test/verify-guard.test.mjs`).
- Read the orchestrator's out-of-sandbox browser run at `.verify-evidence/orchestrator-check.txt` → `node tools/verify/drive.mjs all` → **46 flows PASS**, including `guard-1440`, `guard-1100`, `guard-390`. (I could not start a browser in-sandbox, as expected.)
- Verified the three `GUARD_SOURCE` blocks are byte-identical (node compare) and the two example copies are identical to each other.
- Read the full diff, design note, build report, and `docs/09`; re-derived the guard's behavior by hand to try to break it.

### What I found
- **The fix is sound and matches the notes.** `evalExpr` now wraps the expression in an async IIFE that injects `__acGuard`, awaits the value, then walks it before `returnByValue` flattens it. It refuses `Element`, `DOMRectReadOnly` (which `DOMRect` extends, so `getBoundingClientRect()` is caught), `Map`, `Set`, `CSSStyleDeclaration`, and recurses through arrays and plain objects at any depth. Each error names the kind, the path, and what to return instead. The design note and report describe exactly this.
- **Promise handling is correct:** the wrapper `await`s the expression, so `Promise.resolve(element)` is refused and `Promise.resolve(5)` yields `5` — both asserted in the `guard` flow, which ran PASS.
- **Scope is as the ticket defines it.** The guard only refuses the five named kinds and only recurses into plain objects/arrays; a `NodeList`/`Date`/custom instance would still pass as `{}`. That is out of this ticket's scope (done-check 1 names exactly those five), so I do not treat it as a defect.
- **Subtract/lean:** This is a missing-check bug, so there was nothing dead to remove — the note says so truthfully. The deliberate triplication across three standalone copies is required by done-check 5 and backed by the new gate test; it is not accidental duplication. No existing flow assertions were changed (the `flows.mjs` diff is pure addition).
- **Comments added — judged acceptable.** The change adds JS comments (a 6-line block above `GUARD_SOURCE` in all three `cdp.mjs`, and a 3-line block above the `guard` flow). CLAUDE.md's hard no-comment zone is `orchestrator/` and `sensors/` only; `tools/verify`/`examples` are a deliberately, pervasively commented worked example (104 comment lines in `flows.mjs`, 23 in `cdp.mjs` on master). The `cdp.mjs` comment explains a Chrome/V8 `returnByValue` quirk — squarely the "external-dependency quirks" exception in `docs/02-clean-code-rules.md`. The `flows.mjs` comment references the ticket and matches the file's established per-section style. I surface this for the owner but it does not earn a FAIL.

### What I could not check
- Done-check 1's sub-clause "fails against the helper as it was on 2026-12-22": I could not re-run the old helper in-sandbox. The build report documents running `guard` against the stashed old helper and seeing it fail ("no error came back, a value did"); the live refusal itself held in the orchestrator run, and the logic confirms the old helper (which returned a value) would trip `guardRefuses`.
- The two example apps' own `drive.mjs` were not run — the ticket says they are run by hand after merge; the report states this.
- `undefined`/`NaN` edge cases beyond the click case — left as-is on purpose per the ticket.

---

CHECK done-check-1: PASS - The `guard` flow refused a rectangle (top-level, nested in an object, nested in a list), an element, a Map, a Set and a computed style naming the kind, and ran PASS in the orchestrator browser run.
CHECK done-check-2: PASS - The same flow asserted a number, text, true, false, null, a list, a plain object, a rectangle's `toJSON()` and a click's `undefined` all cross unchanged, and ran PASS.
CHECK done-check-3: PASS - `Promise.resolve(5)` yielded `5` and `Promise.resolve(element)` was refused as an element, both asserted in the passing `guard` flow.
CHECK done-check-4: PASS - All 46 flows passed in the orchestrator run and the `flows.mjs` diff only adds the new flow, changing no existing assertion.
CHECK done-check-5: PASS - The three `GUARD_SOURCE` blocks are byte-identical and `verify-guard.test.mjs` (which fails on a missing or reworded copy) passed in the gates.
CHECK done-check-6: PASS - `docs/09-declaring-a-check.md` adds one sentence stating a check returns numbers/text/booleans/plain lists and that the helper refuses the page's own objects.
CHECK typing: PASS - The change is `.mjs` only and adds no `any`, non-null assertion, unsound type assertion, or ts-ignore/ts-expect-error.
CHECK comments: PASS - The added JS comments sit in the `tools/verify`/`examples` worked-example subtree (outside CLAUDE.md's `orchestrator/`+`sensors/` no-comment zone), the `cdp.mjs` one documents a Chrome `returnByValue` quirk per the allowed exception, and both match the files' pervasive existing style.
CHECK subtract: PASS - The bug is a missing check with nothing dead to remove, and the note says so; no surplus code was left beside the addition.
CHECK lean: PASS - The three identical copies are mandated by done-check 5 and guarded by a gate test, not accidental duplication, and no existing code is left dead or unneeded.
CHECK notes: PASS - The design note and build report accurately describe the guard's mechanism, scope, triplication rationale and proof.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`, so no separate documentation-writer pass applies.

VERDICT: PASS
