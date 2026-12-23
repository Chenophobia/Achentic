# ACH-54 design

Goal: mission control shows the delivered logo where "Motherlode" stood, and carries the delivered icon.

## Found
- The earlier attempt (`stale/ACH-54-1798061095355`) does all eight checks. Its one red gate was the older page test,
  which refuses any `<link`; check 6 needs three. The review now asks for that rule to be narrowed.
- The word is one element, `#brand b`, with three CSS rules. The server served `/` and `/api/*`, nothing else.
- `new URL()` folds `..` and `%2e%2e`, so icons must be matched on the raw request path.

## Shapes
- Whole ticket: merge the old attempt, or rebuild. Merge: it passed every other test and all flows.
- Logo: `<img src>` needs a fourth served file, which check 7 forbids. Inline SVG with `role="img"` chosen.
- Icons: a directory server with a traversal guard, or one table of every public file. The table chosen: no path is
  built from the request.
- Old test: a lookahead on `href="\/icon` (the old report's proposal) would also allow `/icons/x` or `/iconx`. Chosen:
  take out only the exact links to the three files, then apply the old expression unchanged. One function, used by the
  page test and by a test that feeds it pages it must refuse.

## Removed or simplified
- The three `#brand b` rules, `#brand`'s column direction and gap, the `page()` closure and the separate `/` route.

## Files
- From the merge: `mission-control/public/`, `server.mjs`, `README.md`, `test/brand.test.mjs`, `tools/verify/flows.mjs`.
- New here: `mission-control/test/mission-control.test.mjs`, `docs/05-unverified.md`, these notes.

## Risks
- Main moved (helper agents taken out). Merge only, never copy files over; the tests and all flows run again.
- Narrow phones: the logo is wider than the word was. The flow measures overlap and sideways scroll.
