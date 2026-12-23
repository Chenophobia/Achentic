# ACH-54 build report

**Not done by the repository's rule: `sh scripts/gates.sh` exits 1.** One test of 635 fails. Everything else passes.

## The gate failure, not resolved
`mission-control.test.mjs`, "the page is one file that asks only this server for data...", refuses any `<link` in the page.
Check 6 and "Known" ask for three links in the head. Both cannot hold. CLAUDE.md says not to edit a test to get to green
and to say so, so the test is unchanged. It was not dodged either (for example by adding the links from a script).

Proposed change, for the owner to allow (send back with a note): in that test's `doesNotMatch`, replace `<link\b` with
`<link\b(?! rel="(?:icon|apple-touch-icon)" href="\/icon)`. Checked against the new page: the old expression matches, the
narrowed one does not, and still refuses a stylesheet or an outside icon. `docs/05-unverified.md` then needs updating.
## Tries 2 and 3, after two rejections: no code changed, still red
Both times: 634 of 635 pass, all 54 flows pass. The assertions after the failing one hold by hand (suite not run with fix).
**Another try without new permission will end the same way.** Neither rejection allows a test change, and the ticket and
rules are unchanged on `master`. The one way found to pass with the test untouched is to add the links from a script,
which dodges the test and is not the "plain links in the page's head" the ticket describes, so it was not done.
**Note to send back with:** "You may narrow `<link\b` in `mission-control.test.mjs` to allow the three icon links."

## Changed
- Top strip: the delivered logo, inline, where "Motherlode" stood. 118px, 96px at 1250 and below, 104px on a phone.
  Added `role="img"` and `aria-label`; dropped `xmlns`, which inline SVG does not need. Shapes and colours are unchanged.
- Title "Achentic · Mission control", home-screen name "Achentic", three icon links, the three icon files byte for byte.
- `server.mjs`: one table of the four public files, matched on the raw path, so `..` paths are 404 (`/..` included).
- New `brand.test.mjs` and flow `brand`; mission control README; an entry in `docs/05-unverified.md`.

## Removed or simplified
The three `#brand b` rules, `#brand`'s column direction and gap, the `page()` closure and the separate `/` route.

## Proof
- `brand.test.mjs`: 7 of 9 failed before, 9 pass after (`.verify-evidence/brand-test-before.txt`, `brand-test-after.txt`).
  The two that passed before guard things that must not change: the access word and no full-screen mode.
- Flow `brand`: failed on the old page, passes on the new one. All 54 flows passed.
- Positions: count, roles and buttons identical before and after at 1440×900, 1180×820 and 820×1180. On phones the count
  moved 6.6px right, not the ticket's 8, and touches nothing.
- Pictures: `.verify-evidence/before-<size>.png` and `brand-<size>.png`. Gate output: `.verify-evidence/gates.txt`.
- After the before run, the flow's "cut off" test was corrected: it flagged the big number on the old page.

## Not verified
A real iPhone home screen, a real screen reader, the icon in a real browser tab, any browser but Chrome.
