# Keep the chosen project across a reload, and keep the top bar above Overview on a phone

Depends on: ACH-4

## Goal
An address that names a project opens on that project, and on a narrow screen the person can always get from Overview or All tickets back to the chambers without the browser's back button.

## Done-check (must be able to pass or fail)
On the mission control page, run against the made-up demo home with `--live` (two projects):
1. Click a project's tab, then reload the page: the same tab is still marked and the chambers, Needs you and All tickets still show only that project. The same when the address is opened in a new browser tab.
2. Click a project's tab, open Overview, then reload: Overview is open with only that project's card and the same tab marked.
3. An address that names a project that does not exist shows All, after the list of projects has arrived and not before.
4. At 390 and at 820 pixels wide, with Overview open and with All tickets open: the top bar with its buttons and the row of tabs stay visible and usable above the page, and the Overview and All tickets buttons close their page again.
5. At 1440 and 1100 pixels wide nothing changes.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- A test that fails without the change and runs the page's own logic for reading the address, not a copy of it: the project named in the address is still the chosen one after the list of projects arrives, whichever of the page's first answers comes first; a name that is not in the list falls back to All.
- A test on the page's text that fails without the change for step 4.
- In the report: for each step above, whether it was seen in a browser or only read from the code.

## Known
- Seen in a real browser on 2026-12-19, on the merged ACH-2 page against the demo home with `--live`. Opening the address ending in `#learn-japanese`, and also `#learn-japanese/overview`, shows the All tab marked and both projects, eight seconds after the load as well; the address itself keeps the project's name. Clicking a tab works: the tab is marked, the chambers and Needs you show only that project and the address changes.
- ACH-2's done-check step 3 asked for this: "The choice is part of the page address, so a reload keeps it." The verifier marked it "N/A", because no browser can start in the build sandbox.
- In the same browser at 390 pixels wide, Overview covers the whole screen, top bar and tabs included, and has no close control. All tickets has always done the same at that width. On a phone there is no Escape key.
- The rest of ACH-2 was checked in the same browser and works at 1440 and 1100 pixels wide: the tabs with their dots and counts, the Overview cards with uptime, checks strip, money bars, phase bar and errors, Machines, Activity, Escape and the status line opening Overview.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-5`. Do not push.
