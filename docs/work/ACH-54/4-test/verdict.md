# ACH-54 verdict: the logo and icons on mission control

The goal was that mission control shows the delivered logo and the name Achentic, and carries the delivered icon, with nothing else becoming readable. The change does this. I found no fault that blocks it, only two small overlaps in the check code. My own extra attack requests on a running server were refused, so that part rests on the repository's tests and on reading the code.

## What I ran
- **Gates:** `sh scripts/gates.sh` exits 0, with 599 tests and 0 failures.
- **Tests on their own:** I ran `brand.test.mjs` and `mission-control.test.mjs` again. All 28 pass, against the real server over HTTP.
- **Project check:** I read the orchestrator's run in `.verify-evidence/orchestrator-check.txt`. It is newer than the last commit, exits 0, and all 54 flows pass, including `brand`.
- **Delivered files:** the three icons are byte for byte the files in commit `3f900f5`. The shapes, colours and transforms of the logo in the page match `logo.svg` exactly. Only the outer tag differs: it gains a role and label and drops `xmlns`.
- **Positions:** I compared `before-brand.log` with the new `brand.log`. The count, roles and buttons have identical positions at 1440×900, 1180×820 and 820×1180. On phones the count moved 6.6 pixels right and touches nothing.
- **Pictures:** I looked at the new page at 1440×900, 820×1180, 390×844, 320×568 and 844×390, and the old page at 1440×900.

## What I found
- **The server change is sound.** Icons are looked up by exact name in a fixed table, using the address as it was sent. No file path is built from a request, so `..` has nothing to act on.
- **The older page test was narrowed as the review asked.** It removes only the three exact icon links, then applies the old rule unchanged. It still refuses a stylesheet link, an icon link to another site, and `/iconx.png`.
- **The notes match the code.** The design note, the build report and the mission control README describe what is there. Nothing in the README became untrue.

Two minor notes, neither blocking:
1. The new `apart` and `within` helpers in `tools/verify/flows.mjs` do nearly the same as `meet` and `inside` in `censusWhole`. The older pair runs inside the page and the new pair outside it, so they cannot be shared as written.
2. The three icon links are written out in both `brand.test.mjs` and `mission-control.test.mjs`. Changing an icon link means editing both, and the build report mentions only one.

## What I could not check
- **My own attack requests.** Starting the server with an access word, starting the preview, and writing a probe file were each refused for lack of approval. I did not try requests beyond the 18 bad addresses in the author's test.
- **The browser check.** Chrome cannot start in this sandbox, so sizes and positions come from the orchestrator's run.
- **Real devices.** No real iPhone home screen, screen reader, browser tab icon or browser other than Chrome was tried. The build report says the same.
- **A busy top strip.** The demo pictures all show 0 agents working, so a two-digit count beside the logo on a phone was not seen.
- **Leftover processes.** Nothing listens on ports 7170 to 7179, and no server I tried to start came up. The process list itself is blocked here. I removed my temporary files, and the checkout is unchanged.

CHECK done-check 1: PASS - The logo stands where Motherlode stood in the pictures, and its shapes and colours match the delivered `logo.svg` exactly as inline vector drawing.
CHECK done-check 2: PASS - The orchestrator's `brand` flow measured 118, 96 and 104 pixels, unchanged positions at the three larger sizes, and no overlap, cut-off or sideways scroll on phones.
CHECK done-check 3: PASS - The flow read one image labelled "Achentic" with no other text in the logo's place, though no real screen reader was used.
CHECK done-check 4: PASS - The test that looks for Motherlode in the served page passes, and my own search finds the word only in that test, the ticket and the work notes.
CHECK done-check 5: PASS - The served page has the title "Achentic · Mission control" and the home-screen name "Achentic", though no real iPhone was used.
CHECK done-check 6: PASS - The page links all three icons for the right uses, and the tests get each exact delivered file from the server with the right content type.
CHECK done-check 7: PASS - With an access word set, the three icons are served without it, 18 other or `..` addresses get 404, and the ticket data still answers 401.
CHECK done-check 8: PASS - The page has no manifest and no full-screen setting, and a test guards that.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ignore marker or other escape hatch.
CHECK comments: PASS - No new comment was added; one existing line in the selector list at the top of `flows.mjs` was extended to name the logo.
CHECK subtract: PASS - The three style rules for the old word, the separate page function and the separate `/` route went, replaced by one table of public files.
CHECK lean: PASS - No code is left dead, and the only overlaps are two small geometry helpers and the icon links listed in two tests.
CHECK notes: PASS - The design note and build report match the code, the test counts and the measured positions.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`; the mission control README was still updated and is correct.

DECIDED: Mission control now carries your Check logo and the name Achentic at the top, and the name Motherlode is gone.
DECIDED: The browser tab and a phone's home screen use the same mark, and these three icon files can be fetched without the access word while everything else stays locked.
DECIDED: The older test that refused every link in the page now allows exactly these three icon links and still refuses all others.

VERDICT: PASS+NOTES
