# Mission control carries the Achentic logo and name

Short name: Logo on mission control
In one sentence: Mission control shows your Check logo with the name Achentic at the top, and the same mark is its icon in the browser tab and on a phone's home screen.
Version: minor
Preview: /

## Goal
The owner picked a logo on 2026-12-23, a gold check mark that turns into an A, and wants it on mission control. The page is called Achentic from now on; the name Motherlode goes away.

## Done-check (must be able to pass or fail)
1. The top strip shows the logo (the mark and the name Achentic) where the word Motherlode stood. It is drawn from the delivered `logo.svg`, shapes and colours unchanged, and stays sharp at any zoom.
2. The logo is about 118 pixels wide on a computer, 96 where the strip gets its narrow form (1250 pixels and below) and 104 on a phone. At 1440×900, 1180×820 and 820×1180 the rest of the top strip stands exactly where it stood before. At 390×844, 320×568 and 844×390 nothing in the strip overlaps, wraps or is cut off, and the page does not scroll sideways. A flow of the project check covers these sizes.
3. A screen reader reads the logo as "Achentic", once.
4. "Motherlode" is found nowhere in the page. A test looks for it.
5. The browser tab reads "Achentic · Mission control". On an iPhone's home screen the suggested name is "Achentic".
6. The tab icon is the delivered `icon.svg`, with the 192 pixel picture for browsers that do not take an SVG icon, and the 180 pixel picture is the icon for a phone's home screen. Tests ask the server for each of the three and get the exact file back with the right content type.
7. The three icons are served without the access word, as the page itself is, because a phone and a browser fetch them without it. Nothing else becomes readable: the server answers exactly these three names, and a test that asks for another file in that folder, or for a path with `..` in it, plain or encoded, gets 404.
8. How the page opens does not change: from the home screen it opens in the browser as today, without a full-screen mode.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The output of the tests of checks 4, 6 and 7, failing without the change.
- Pictures of the top of the page before and after, at 1440×900, 820×1180 and 390×844.

## Known
- The delivered files are in the commit `3f900f5e7db5eac09b797357f45dd225bbfc1320`, folder `tickets/drafts/logo/`: `logo.svg`, `icon.svg`, `icon-180.png` and `icon-192.png`. They are fetched into this project's clone together with this ticket, so `git show <commit>:<path>` reads them without a network. Take them byte for byte; do not redraw them. That folder itself does not come along: each file goes where the page or the server uses it.
- The placement was tried on the demo page at all sizes of check 2 with exactly these widths. The strip did not move at the first three sizes, and on phones the count beside the logo moved 8 pixels to the right with room to spare.
- The word stands in one place today, the top strip. The tab title is "Mission control" and there is no icon at all.
- The server serves one page and the API, and no other file. Three plain links in the page's head are enough for the icons; no web app manifest is needed.
- The colour rule of the page holds: colour on the wall means a role. The logo's gold is the page's own gold.
- Mission control's other wording ("Mission control is not answering" and so on) stays: mission control is what the page is, Achentic is its name.

## Constraints
- No new dependency.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
