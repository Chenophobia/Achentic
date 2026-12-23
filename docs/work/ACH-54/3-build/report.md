# ACH-54 build report

All eight checks are met. `sh scripts/gates.sh` exits 0 and all 54 flows of the project check pass.

## A test was narrowed, on the owner's instruction
`mission-control.test.mjs`, "the page is one file that asks only this server...", refused every `<link`. Check 6 needs
three in the head, and the review notes of 2026-12-23 21:24 ask for the rule to be narrowed. It now takes out exactly the
three links to `/icon.svg`, `/icon-180.png` and `/icon-192.png`, once each, then applies the old expression unchanged.
A new test in the same file shows it still refuses a stylesheet link (also one pointing at `/icon.svg`), an icon link to
another site (`https://` and `//`), and `/iconx.png`. Changing an icon tag in the page means changing it in the test.

## Changed
- Merged the earlier attempt (`stale/ACH-54-1798061095355`); this branch's text was kept in the three conflicting files.
- Top strip: the delivered logo, inline, where "Motherlode" stood: 118px, 96px at 1250 and below, 104px on a phone.
  Added `role="img"` and `aria-label`, dropped `xmlns`. The drawing is otherwise character for character the delivered one.
- Title "Achentic · Mission control", home-screen name "Achentic", three icon links, the three icon files byte for byte.
- `server.mjs`: one table of the four public files, matched on the raw path, so `..` paths are 404.
- `brand.test.mjs`, flow `brand`, mission control README, `docs/05-unverified.md`.

## Removed or simplified
The three `#brand b` rules, `#brand`'s column direction and gap, the `page()` closure and the separate `/` route.

## Proof (all in `.verify-evidence/`)
- `gates.txt`: exit 0, 599 tests, 0 failures.
- `brand-test-before.txt`: 7 of 9 fail on the old page and server. `brand-test-after.txt`: 9 pass. The two that pass
  both times guard what must not change (the access word, no full-screen mode).
- `check-result-1.txt`: flow `brand` fails on the old page. `check-result-2.txt`: all 54 flows pass.
- Pictures: `before-<size>.png` and `brand-<size>.png` at all six sizes.
- Positions (`before-brand.log`, `brand.log`): count, roles and buttons identical at 1440×900, 1180×820 and 820×1180.
  At the three phone sizes the count moved 6.6px right (the ticket expected 8) and touches nothing.

## Gate failures
None on this try. Earlier tries failed only on the old link test above.

## Not verified
A real iPhone home screen, a real screen reader, the icon in a real browser tab, any browser but Chrome.
