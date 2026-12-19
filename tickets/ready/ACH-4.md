# No Needs you notice for what was already waiting when the page loaded

Depends on: ACH-2

## Goal
Opening or reloading mission control never announces as new the things that were already waiting for the person.

## Done-check (must be able to pass or fail)
On the mission control page, run against the made-up demo home with `--live` (one ticket ready to merge, one blocked, one error that no ticket covers):
1. Load the page and watch it for ten seconds: no notice appears under the Needs you button. The same on a reload, at 1440 and at 390 pixels wide.
2. While the page stays open, make one more thing need the person (a second ticket becomes blocked, or a second error that no ticket covers arrives): within one refresh a notice that names only that new thing appears under the button and goes away after a few seconds.
3. Something that stops needing the person and later needs them again is announced again.
4. The count on the button and the cards in the panel are unchanged by this ticket.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- A test that fails without the change and runs the page's own notice logic, not a copy of it: with the page's data arriving in every order it can arrive in on load (tickets first, monitoring first, an empty first answer), there is no notice; a need added afterwards gives exactly one notice that names it.
- In the report: whether step 1 and step 2 were seen in a browser or only read from the code.

## Known
- Seen in a real browser on 2026-12-19, on the merged ACH-1 page against the demo home with `--live`, on three loads at 1440 and 390 pixels wide: about a second after the page appears, the notice shows "LJA-5 blocked · LJA-2 ready to merge". Both were waiting before the page was opened. The error that no ticket covers is not named.
- ACH-1's done-check step 7 asked for this: "Nothing appears for what was already waiting when the page loaded." The verifier passed it by reading the code, because no browser can start in the build sandbox.
- Everything else in ACH-1 was checked in the same browser and works: the panel opens under the button, closes on Escape, on a click outside and on a second click, and the chambers use the full width.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-4`. Do not push.
