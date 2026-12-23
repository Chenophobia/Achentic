# ACH-29 report

## Changed
- 601-1250px is now the wall of six chambers, filling the screen (the 900x620 shaft is gone).
- Role names are left out at 1400px and below; above, cells are as wide as their name. At
  1150px and below the census has its own row. A tap on a mark names the role.
- No mid-word breaks; a merging card's tag drops under its number instead of cutting it off.
- Touch: 44px controls, pressed state, no grey flash, no double-tap zoom, tap for every `title`.
- Legend fits between tabs and bottom bar. No arrival notice while a ticket is open.
- New `tablet` flow; `phone` flow asserts 13(b) and 13(c).

## Beyond the ticket's letter (please judge)
- 1251-1400px also loses role names: they did not fit there either ("Docume...").
- Wide screens: census cells are no longer all the same width.
- With a ticket open the notice is not shown at all.

## Known faults
820px shaft: removed. "Achenti c", "Japane se": fixed. "Docum...", "D... R...": fixed. Legend
and notice sideways: fixed. The two 2026-12-22 faults already fixed: untouched, still green.

## `title` attributes
Removed: close button (has `aria-label`), bug-ticket button (status is its text). Open on a tap:
top-bar activity line, agent row, Done total (two forms), Done project name and figure, uptime
dots (two strips), session and helper last action, day bars, money "in total", phase bar (two),
"Paused" on a tab (also selects the tab). A card's last action is in the opened ticket.

## Proof
- `sh scripts/gates.sh`: ok, 452 tests.
- `drive.mjs all`: 51 flows passed, about 6 minutes.
- `phone` run against the 2026-12-22 page (`6db3424`): 13(b) fails at 667x375 and 844x390,
  13(c) fails with a ticket open at all six sizes.
- By eye, 820x1180 and 1180x820: the wall uses the whole screen, titles read on two lines, all
  eleven marks show, nothing squeezed. Meta and project lines on cards are shortened with dots.

## Failures on the way
- First `tablet` run passed while the screenshots showed clipped marks, a cut tag and a name
  colliding with its count (the last one silenced as "noise"). Fixed, silencing removed,
  assertions added.
- Rotation: 39 instead of 40; the restore's own clamp was recorded. Fixed.
- `ticket-popup` at 390x844: 30x30 close button, small field; touch rules had left the phone
  query. Fixed.

## Not verified
- No real iPad or iPhone, and no Safari.
- After the last run I removed a shortcut that skipped four views at 834x1194, and no request
  was left to run it.
- A notice already showing when the screen is turned stays where it was for its six seconds.
