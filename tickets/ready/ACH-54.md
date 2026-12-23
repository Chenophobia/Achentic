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
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-54`. Do not push.

## Notes from your review (2026-12-23 21:24)
The gates failed three times on one older test: "the page is one file that asks only this server for data and holds no made-up tickets" in `mission-control/test/mission-control.test.mjs`. That test refuses any `<link` in the page, and done-check 6 of this ticket needs three icon links in the page's head. The ticket changes that rule on purpose, so changing the test here is not "a test edited to get the gates green". Do this:

1. Narrow the rule in that test so that it allows exactly the icon links to this server's own three icon files (`rel="icon"` and `rel="apple-touch-icon"`, with an `href` that begins with `/icon`) and nothing more. It must still refuse a stylesheet link, any other `<link`, an icon link to another site, and everything else it refuses today.
2. Prove in the same test file that the narrowed rule still refuses those: a page text with a stylesheet link and one with an icon link to another site must both fail the rule.
3. Say in the build report that this test was narrowed, and why.

The earlier attempt's work is not lost. Its commits are in the newest local branch named `stale/ACH-54-…` (`git branch --list 'stale/ACH-54-*'`). You may take that work over with `git merge <that branch>` instead of building it again. Know this before you do:

- The main branch has moved since that attempt: a set of helper agents was taken out again, which changed `mission-control/server.mjs`, `mission-control/README.md` and `docs/05-unverified.md` among others. Never copy single files over from the old branch, because that would undo the main branch's changes. A merge keeps both.
- The merge will stop in `docs/05-unverified.md` and may stop in `tickets/ready/ACH-54.md`. Keep this branch's version of both (the main branch's text), then add to `docs/05-unverified.md` only what is still unverified for this ticket. The old line there that says the gates are red no longer applies once step 1 is done.
- If the merge stops anywhere else and the right result is not plain, build the ticket again instead. Nothing depends on reusing the old work.

Run the gates and the project check before you finish, whichever way you took.
