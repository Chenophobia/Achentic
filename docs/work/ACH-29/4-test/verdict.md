# Verdict on ACH-29: mission control works by finger and fills an iPad

Goal: mission control fills the screen from 601px up to a wide screen, and nothing on it needs a mouse. **It does, as far as emulated Chrome can show.** I found no fault that blocks the merge, only five small notes.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0, with 499 tests passing and none failing.
- **Project check:** I can't start Chrome here, so I read the orchestrator's run. It started after the last commit (08:21:08): 51 flows passed, exit 0, from 08:22:14 to 08:31:11, about 9 minutes.
- **Screenshots:** I opened about 25 from that run, covering tablet, sideways phone, 1440 touch and the mouse layouts at 1100 and 1440.
- **Old page against new tests:** in a throwaway copy I ran the branch's page tests on `master`'s page. The new "fill the wall's own box" test failed there and the other 17 passed, so that test does catch the old fault.

**By eye (step 12):**
- **820x1180:** six even chambers run from under the tabs to the strip, with no empty band. Card titles read on two lines, and "Learn-Japanese-Anki" breaks after a hyphen. It is narrow, but not squeezed.
- **1180x820:** roomier, with full project names on the cards.

## Notes, none blocking
1. **"More" on an error closes Needs you.** The report admits this, and it is on `master` too. The click redraws the card, and the click-outside handler (`mission-control/public/index.html:1549`) then takes it for a click outside. I confirmed this by reading, not by running it. With a finger you must reopen the panel to see the link, so it deserves a fix.
2. **Two 44px checks overlap.** `touchSound` in `tools/verify/lib/layout.mjs` measures size again where `layoutSound` already does, and the phone and tablet views call both. They differ: the new one also covers hidden controls, `summary` lines, fields and strips, and clips to what is shown. The overlap is a few lines.
3. **Mouse users lose role names from 1251 to 1400px wide.** The report says so. Hovering over a mark still gives the name.
4. **The arrival notice hangs over the tab row at 1366 and 1440.** It met no tab with two projects, but many projects could put a tab under it. `master` places it the same way, and step 13 only covers phones.
5. **Small inaccuracies in the notes.** The report says the check takes "about 7 minutes"; this run took about 9. The design note says six phone-only size declarations were folded in; the diff shows more.

## What I could not check
- A real iPad, iPhone, Safari or finger. `docs/05-unverified.md` says this too.
- My own interactive run. I wrote a probe to drive the page outside a browser, but saving it was refused, and so was starting the server by hand. Tap, tip and rotation results therefore rest on the orchestrator's run and my reading of the code.
- That the legend and notice checks fail on the page of 2026-12-22. That is the author's run; I only confirmed that the old legend had no height limit.

I changed nothing in the repository, removed my temp files, and nothing is listening on ports 7160 to 7169.

CHECK done-check 1: PASS - The `tablet` flow passed in the orchestrator's run at all seven sizes, with a screenshot saved for every view and size.
CHECK done-check 2: PASS - The flow's chamber measurements passed, and the screenshots I opened show six chambers filling the space from tabs to strip.
CHECK done-check 3: PASS - Names and titles in the screenshots break only at spaces and hyphens, and cards give the title two lines.
CHECK done-check 4: PASS - The flow found no overlap or cut name, every mark has an accessible name, and its scripted tap on a mark showed the role's name.
CHECK done-check 5: PASS - All nine columns show at 1024, crew, tries and phase are gone at 744, and Overview has two cards to a row at 744.
CHECK done-check 6: PASS - The flow turned 820x1180 to 1180x820 and back with a ticket open, and the ticket and its scroll position were kept.
CHECK done-check 7: PASS - The flow found every title written out or in a tappable strip, the legend says "Tap a card", and the report accounts for the titles on master.
CHECK done-check 8: PASS - The flow measured every drawn control at 44px or more by touch, also at 1440x900, and the mouse screenshots keep the small sizes.
CHECK done-check 9: PASS - The flow found a pressed-state rule and touch-action manipulation on every control and no native tap flash, though no real finger pressed anything.
CHECK done-check 10: PASS - The phone, ticket-popup, needs-you-open and all earlier flows passed in the same run.
CHECK done-check 11: PASS - The whole check took about nine minutes by its own logs, under the limit of twelve.
CHECK done-check 12: PASS - I opened both screenshots and saw the wall using the whole screen with readable card titles and nothing squeezed.
CHECK done-check 13: PASS - The phone flow passed its bottom bar, legend and notice assertions at all six sizes, but their failure on the old page is the author's run and not mine.
CHECK typing: PASS - The change is plain JavaScript and the diff adds no type assertion, ts-ignore or ts-expect-error.
CHECK comments: PASS - No new comment was added; one existing comment in flows.mjs was shortened and another was deleted.
CHECK subtract: PASS - The 820px rule, the phone-only touch sizes, two title attributes and the repeated failure helpers in the flows were removed or merged.
CHECK lean: PASS - No dead code was found, and the 44px check that partly overlaps layoutSound covers more controls and is small enough to be a note.
CHECK notes: PASS - The design note and report describe what the code does, apart from the run time and a low count of folded declarations.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

VERDICT: PASS+NOTES
