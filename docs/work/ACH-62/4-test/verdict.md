# Verdict on ACH-62: the board is always one click away

The goal is to get back to the board with one click from any view, however the page was opened. The change does that. I found no wrong behaviour, only four small notes.

## What I ran
- **Gates:** `sh scripts/gates.sh` ended with `gates: ok`, 758 tests passed and 0 failed.
- **Project check:** I read the orchestrator's run, because Chrome cannot start in my sandbox. It shows 61 of 61 flows passing. It ran after the last commit, and it includes the new `board` flow at 1280, 820 and 390 wide.
- **New tests against the old page:** in a temporary copy, all 14 fail on the page as it was before, for the right reasons (wrong view, wrong address, no "Loading"). All 14 pass on the new page.
- **Random walk (mine):** 3,000 seeded walks mixed opening views, changing tabs, Back and Forward. Of 20,050 closes with the logo or Wall, none landed on a wrong view, project or address.
- **Old page against new page in jsdom (mine), where Back is asynchronous as in a browser:**
  - The logo with Needs you or the Legend open, Wall with Needs you open, a click beside the ticket, and Escape all left the old page stuck. The new page shows the board.
  - Two closes in one instant, or 60 ms apart, with an older view underneath ended on the Overview before. They now end on the board.
  - Browser Back still goes one step.
  - With a silent server the old page says "0" and "No project has run yet". The new one says "Loading…". The message for a server mistake is unchanged.
- **Pictures:** I looked at the board after the logo, the Overview opened directly, the loading views and the ticket pop-up. They match the claims.
- **Merge:** the branch merges into today's `master` without conflicts.

## Notes, none blocking
1. **The design note is out of date in one place.** It says a history entry is marked `{ over: project }` and compared with the chosen project. That was the first version. The code now stores only true or false (`mission-control/public/index.html:1301`) and corrects the address after going back. The build report says so in item 4.
2. **The test count is understated.** The report and `docs/05-unverified.md` say 13 of the 14 new tests fail on the old page. I saw all 14 fail.
3. **Ctrl- or Cmd-click on the logo opens the board of All**, not of the chosen project, because the link's address is always `/`. A normal click keeps the project, which is what the ticket asks.
4. **Formatting slip:** a space is missing in `&&geo.right` in the `ticketPopup` flow in `tools/verify/flows.mjs`.

The report's own open point is true. While loading, the phase heads and "Needs you" still show 0. The ticket only forbids "0 working" and "No project has run yet".

## Code against the standards
- `showBoard()` and `toggle()` replace `closeDetail`, `toggleOverview`, `toggleBooks` and the separate Wall and Escape branches. No reference to the old names is left in the code.
- The edits to existing checks are sound. They follow the pop-up's new place, the logo now being a link, and Close now landing on the board. The overlap check now compares only text that is visible.
- The change adds no type assertion or other escape hatch.

## What I could not check
- **My own live server:** starting the preview server needed an approval nobody could give, and so did two attempts to run a larger probe script. My own runs therefore drove the real page script without a server. The proof on the running app at the three widths is the orchestrator's browser run.
- **Not covered by anyone:** a real iPhone or iPad, a tab the browser restored itself, a return from signing in, and a screen reader.
- **Left running:** I started no server, and nothing listens on ports 7160 to 7169. The process list is blocked here, so the ports are my only evidence. My temporary files are removed and the working tree is clean.

CHECK done-check 1: PASS - The browser run shows the board from a directly opened Overview by its button, Escape and Wall, also after both kinds of reload, and my own runs of the page script agree.
CHECK done-check 2: PASS - The browser run shows the board from a directly opened All tickets by its button, Escape and Wall at the widths where each exists.
CHECK done-check 3: PASS - The browser run closes a directly opened ticket with Close, Escape, Wall and a click beside it, and my jsdom run confirmed Escape's cancel event and the click beside it.
CHECK done-check 4: PASS - Ticket then All tickets, and Overview then All tickets, both close to the board in the browser run, and 20,050 random closes with the logo or Wall never led to another view.
CHECK done-check 5: PASS - The browser run presses the logo from every view, with Needs you and the Legend open and with Enter, and confirms its label, its pointer and the kept project.
CHECK done-check 6: PASS - Back from the Overview and from a ticket shows the board in the browser run, and my jsdom run confirmed it for the Overview.
CHECK done-check 7: PASS - With a silent server the page says "Loading…" and neither "0 working" nor "No project has run yet", and a server mistake shows the same message as before.
CHECK done-check 8: PASS - The browser run keeps the Overview open while its tab changes the project, and the tab code that serves All tickets in the same way is unchanged.
CHECK typing: PASS - The diff is plain JavaScript and adds no assertion, no ignore directive and no other escape hatch.
CHECK comments: PASS - A search of the added lines in the scripts and the page found no comment.
CHECK subtract: PASS - closeDetail, toggleOverview, toggleBooks and the separate Wall and Escape branches were removed and folded into one showBoard and one toggle.
CHECK lean: PASS - No reference to the removed functions is left, the layout check reuses its existing clipping function, and I found no near-duplicate.
CHECK notes: PASS - The build report describes the code as it is and itself corrects the design note's one outdated passage about the history mark, and the test count is off by one on the safe side.
CHECK docs: N/A - The repository has no scripts/docs-standard.json, though the mission control README does match the new behaviour.

DECIDED: Closing the Overview, All tickets or a ticket always shows the ticket board of the chosen project, also for a ticket that was opened from one of those lists.
DECIDED: The logo is now a link to the board, and an open ticket starts below the top strip so that the logo can always be clicked, which means a ticket no longer fills the whole phone screen.
DECIDED: Until the first data has arrived the page says that it is loading instead of showing that nothing is running.

VERDICT: PASS+NOTES
