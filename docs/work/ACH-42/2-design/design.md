# ACH-42 design

## What I found

The "helper" is `CdpSession.evalExpr` in `tools/verify/lib/cdp.mjs`, duplicated byte-for-byte
(apart from three deliberate extras) in `examples/tiny-notes/tools/verify/lib/cdp.mjs` and
`examples/tiny-notes-ts/tools/verify/lib/cdp.mjs` (those two are identical to each other).
It calls `Runtime.evaluate` with `returnByValue: true`. V8's `returnByValue` serializes by
each object's own enumerable properties; `DOMRect`, `Element`, `Map`, `Set` and
`CSSStyleDeclaration` keep their real data behind prototype getters or internal slots, so
they all arrive as `{}`, exactly the probe in the ticket's Known section shows. All 27 current
rect reads in `tools/verify/lib/layout.mjs` and `flows.mjs` already reduce to numbers/booleans/
text inside the page (or call `.toJSON()` through `JSON.stringify`) before returning, so none of
them break under a guard — confirmed by re-reading every `getBoundingClientRect`/
`getComputedStyle`/`new Map`/`new Set` use in both files.

## Shapes considered

1. Inspect the value after it comes back (already `{}` by then — too late, the type is gone).
2. Ask Chrome for the `RemoteObject` (`returnByValue: false`) first, check `className`, then
   re-evaluate with `returnByValue: true` — two round trips, and still only checks the root,
   not a value nested inside a list or object.
3. **Chosen:** walk the value *inside the page*, before V8 serializes it, recursively, and
   throw a descriptive `Error` the moment it meets an `Element`, `DOMRectReadOnly` (covers
   `DOMRect`), `Map`, `Set` or `CSSStyleDeclaration`, naming the path and what to return
   instead. The thrown error surfaces through the existing `result.exceptionDetails` branch
   `evalExpr` already has. One round trip, checks at every depth, works for a promise because
   the wrapper `await`s the expression before guarding.

## Files touched

- `tools/verify/lib/cdp.mjs`, `examples/tiny-notes/tools/verify/lib/cdp.mjs`,
  `examples/tiny-notes-ts/tools/verify/lib/cdp.mjs` — add the identical guard function and wrap
  `evalExpr`'s expression with it.
- `tools/verify/flows.mjs` — one new flow, `guard`, proving the five refusals and the eight
  pass-through cases.
- `mission-control/test/verify-guard.test.mjs` — new gate test: the three copies' guard source
  must be byte-identical and present in all three.
- `docs/09-declaring-a-check.md` — two sentences on what a check returns and that the helper
  refuses the page's own objects.

## Removed or simplified

Nothing in this helper was dead weight to remove; the bug is a missing check, not surplus code.
The guard function itself stays as small as the five kinds and one recursion require — no
registry, no class hierarchy, no options object.

## Risks

- `undefined` and `NaN` are left exactly as they arrive today (ticket says so explicitly).
- The wrap adds one more async frame; no flow times anything against evalExpr's own latency.
- Three hand-kept copies can drift again later; the new gate test is the backstop, not a shared
  module (the example apps must stay standalone).
