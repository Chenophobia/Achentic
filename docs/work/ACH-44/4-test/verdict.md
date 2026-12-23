# ACH-44 verdict: the ticket pop-up finished

Goal: the pop-up from ACH-28 is finished. Its button looks like a button, its checklist fits, and Preview opens the finished state. All eight done-checks hold, and I found only small notes. I couldn't run the extra break attempts I had planned (see "What I could not check").

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0 with 456 tests passing.
- **Preview tests:** I ran the four preview test files again on their own, and 20 of 20 passed. Two of them start the real server and fetch a running preview over HTTP.
- **Project check:** I read the orchestrator's run, because Chrome cannot start here. All 50 flows passed. It ran from 03:55:14 to 04:01:19, after the last commit (`b641b9c`, 03:54:16).
- **Failing-before proof:** I read the saved runs against the old page. Done-checks 1, 2, 4 and 5 each fail there, as the ticket asked.
- **Join with master:** master has moved on since this branch started. A trial merge has no conflicts, but I did not run the tests on the merged result.

## What I saw in the screenshots
- **Finished ticket, 1440x900:** a small gold "Preview (home page)" button sits under the title, on the title's left edge. Its label is centred and not underlined.
- **Finished ticket, 390x844:** the button is one full-width row at the bottom. There is one rule under the title and no empty band.
- **Checklist, both sizes:** every visible mark is whole. The long reason wraps to 3 lines on the wide screen and 8 on the phone.
- **Overview, before and after:** the uptime strip is the same, with the same height, segments and single red block. Only the clock times differ.

## Findings (all minor)
1. **Wrong number in the build report.** It says the long reason takes 11 lines on the phone. The report's own screenshot and the orchestrator's both show 8.
2. **One rule now lives in two places.** `mission-control/lib/data.mjs:357` picks the commit a Preview button stands for, and `previewRef` at line 317 already does the same. They agree today. If they ever differ, the waiting tab would start a preview and then wait out its ten minutes.
3. **Design note wording.** Under "Removed or simplified" it says `data.mjs` no longer calls `previewRef` again. Master's `ticket()` never called it, so nothing was removed there.
4. **Similar test code.** `previewOpenedBy` in `tools/verify/flows.mjs` repeats the "click, then find the new tab" steps already in the same flow. The older block also checks that the original page stays put, so it is not a straight copy.

The change adds no type assertion or other escape hatch.

## What I could not check
- **My own break attempts.** I wrote a script covering a moved branch, a squash merge, a deleted branch and a preview that is slow to stop. Saving or running it needed an approval nobody was there to give, so it never ran.
- **A preview that is slow to stop.** From reading the code only: `answering` checks just the port. If the old preview takes more than about two seconds to exit, the tab could still open the old state. The author lists the restart on the same port as a risk and as unverified.
- **Real devices.** I did not check a real phone, a finger or a real safe area.
- **Leftover processes.** Nothing listens on ports 7170 to 7179 and the working tree is clean. The full process list is blocked here. I started no server of my own, and the test files that did have finished.

CHECK done-check 1: PASS - `ticket-popup` passed at all five sizes for Preview and "Try again", and the screenshots show a centred, label-sized button with no underline.
CHECK done-check 2: PASS - The flow found at least 30 rows, whole marks, no sideways scroll and a wrapped long reason at every size, and the All tickets cells it checks still do not wrap.
CHECK done-check 3: PASS - The Overview flows are green, and I opened both 1440x900 pictures and the uptime strip is the same.
CHECK done-check 4: PASS - The `preview` flow opened the merge's commit after a preview started while blocked, and tests cover both the matching and the outdated commit.
CHECK done-check 5: PASS - At 390x844 the flow measured one rule, no band, free room equal to the action row with a button and at most 24px, within its 1px tolerance, without one.
CHECK done-check 6: PASS - `needs-you-open` now waits for AT-2 in the second project, clicks it and confirms that ticket opened, at all three widths.
CHECK done-check 7: PASS - All 50 flows passed in about 6 minutes 5 seconds in the orchestrator's run, and the report gives its own time of 6 minutes 9 seconds.
CHECK done-check 8: PASS - I opened the finished ticket and its checklist at 1440x900 and 390x844 and described above what they show.
CHECK typing: PASS - The change is plain JavaScript, CSS and HTML and adds no type assertion or suppression.
CHECK comments: PASS - A search of the added lines found no new JavaScript comment, and one old comment was removed.
CHECK subtract: PASS - The old three-button row's gap, stretch and ellipsis rules went, the 132px reserve was replaced, and `refExists` became `commitOf` instead of gaining a sibling.
CHECK lean: PASS - No dead code was found, and the two small overlaps in findings 2 and 4 are a few lines each and not straight copies.
CHECK notes: PASS - Both notes describe the code as it is, apart from the wrong phone line count and one loosely worded "removed" item.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`, though the Previews section of `mission-control/README.md` was updated to match the new behaviour.

VERDICT: PASS+NOTES
