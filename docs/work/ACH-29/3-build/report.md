# ACH-29 report
## Changed, removed, and why
- 601-1250px is the six-chamber wall filling the screen; the 900x620 shaft rule is deleted.
- Role names are left out at 1400px and below (above, cells are as wide as their name); at 1150px
  and below the census has its own row; a tap on a mark names the role.
- No mid-word breaks; a merging card's tag drops under its number instead of cutting it off.
- Touch: 44px controls, pressed state, no grey flash, no double-tap zoom, tap for every `title`.
- Legend fits between tabs and bottom bar. New `tablet` flow; `phone` asserts 13(b) and 13(c).
- Second try, after the verifier: the role-name rule also hid the phone's names (now `#census`
  only); money strip, file lines and card Preview links are 44px by touch; phone legend capped
  by height instead of stretched; touch tip says "Tap"; "#42" stays on one line.

## Beyond the ticket's letter (please judge)
- 1251-1400px also loses role names (they did not fit: "Docume..."); wide cells are now unequal.
- With a ticket open the arrival notice is not shown at all (it was hidden behind the pop-up).
## Known faults
All fixed (820px shaft, broken names, cut roles, sideways legend and notice); the two older stay green.
## `title` attributes
Removed: close button (has `aria-label`), bug-ticket button (status is its text). Open on a tap:
top-bar activity line, agent row, Done total (two forms), Done project name and figure, uptime
dots (two strips), session and helper last action, day bars, money "in total", phase bar (two),
"Paused" on a tab (also selects the tab). A card's last action is in the opened ticket.
## Proof
- `sh scripts/gates.sh`: ok, 452 tests. `drive.mjs all`: 51 flows passed, ~6 min (before one CSS line).
- Before the fix the new assertions failed: phone "0 of 11" names; 34px strip, 15-17px file
  lines, 32px Preview. Card titles broken on purpose: `tablet` fails (the exception is gone).
- Phone walls against `master`: only the role-row band differs. Pictures in
  `.verify-evidence/before/` come from today's `master`, which includes ACH-44.
## Gate and check failures, and fixes
- First try: clipped marks and a name on its count passed the flow; rotation 39 for 40; 30x30
  close button on phones. All fixed.
- Second try: I moved "#" into the link, a unit test failed; restored the markup, used `nowrap`.
- The `tablet` flow still ignores the 12px, 15px and 16px text-size findings: they are the phone's
  reading bar, which this ticket does not ask of tablets.
## Not verified
- **The branch conflicts with `master`** (ACH-44) in `index.html` and `05-unverified.md`.
- No real iPad or iPhone, no Safari. The left-aligned "#42" has not been seen in a browser.
- Tap-to-explain figures, dots and bars are not 44px; they are text and marks, not buttons.
