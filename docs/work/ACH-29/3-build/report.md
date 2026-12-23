# ACH-29 report
## Changed, removed, and why
- 601-1250px is the six-chamber wall filling the screen; the 900x620 shaft rule is deleted.
- Role names are left out in the top bar at 1400px and below (above, cells are as wide as their
  name); at 1150px and below the census has its own row; a tap on a mark names the role.
- No mid-word breaks; a merging card's tag drops under its number instead of cutting it off.
- Touch: 44px controls, pressed state, no grey flash, no double-tap zoom, tap for every `title`.
- Legend fits between tabs and bottom bar. New `tablet` flow; `phone` asserts 13(b) and 13(c).
- After the first verdict: phone kept its role names; money strip, file lines and card Preview
  44px by touch.
- After the second: money strip and file lines got the pressed state and no-zoom rule; a touch
  tablet's merging card wraps its line so the pull request link stays visible; three copies of
  `soft` and of the failure cap are now `softly` and `failAll`; `master` is merged in.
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
- `sh scripts/gates.sh`: ok, 461 tests. `drive.mjs all`: 51 flows passed, ~7 min.
- Every control the check lists is now asked for 44 visible px, no zoom and a pressed rule. On
  the unfixed page it failed: strip and file lines (both rules), link showing 23-38px.
## Gate and check failures, and fixes
- First try: clipped marks and a name on its count passed the flow; rotation 39 for 40; 30x30
  close button on phones. All fixed.
- Second try: a unit test failed on moved "#" markup; markup restored.
- Third try: `parallel.test.mjs` failed once on ordering (this branch does not touch the
  orchestrator); it passed alone and on two later runs of the gates.
- The `tablet` flow ignores the 12px, 15px and 16px text-size findings: that is the phone's
  reading bar, which this ticket does not ask of tablets.
## Not verified
- No real iPad or iPhone, no Safari. The pressed state is checked as a CSS rule, not by a finger.
- Tap-to-explain figures, dots and bars are not 44px; they are text and marks, not buttons.
- At 744 wide the merging card's line wraps to three lines and its tag to two.
