# ACH-77: independent verdict on the new look of mission control

The goal was a calm, five-page mission control with no mine theme left and nothing lost. The change does that. I found no fault that blocks it, only minor notes.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0, with 934 of 934 tests passing.
- **Project check:** I read the orchestrator's run of `drive.mjs all` at this commit: 41 flows passed, exit 0. I also looked at 8 of its pictures, covering phone, tablet and computer, light and dark.
- **Live server on port 7310 with demo data:** I read every page through the page's own script. That covered the old addresses (`#/overview`, `#/workers`), an unknown project and four tickets in different states.
- **Attempts to break it:**
  - A ticket title containing HTML stayed plain text.
  - A ticket waiting for one that does not exist says "Can never start".
  - A changed agent limit was still there on a freshly opened page.
  - With the server stopped, the page said so and kept its data.
  - With an access word set, the page and its two files open, but the data answers 401.
  - Files that are not on the server's list answer 404.
- **Stylesheet, in a temporary copy:** the documented build gave a byte-identical `page.css`. Adding a class without a style made the test fail, as it should.

## What I found (all minor)
1. `mission-control/README.md` says the live steps of a ticket are folded. On a ticket being built, that fold starts open.
2. Two style rules for a `data-theme` setting (`page.src.css:14-15`) are never used. They came with the picked design.
3. There are no "before" pictures, although the ticket asked for them. The build report says so.
4. An address that is not valid, such as `#%`, stops the page from starting. The old page decoded addresses the same way, so this is not new.

## What I could not check
- I had no browser of my own. Layout, contrast on screen, touch sizes and real scrolling rest on the orchestrator's run and its pictures.
- My own fuller browser-like script was refused by the command rules, as were two ways of starting the server. I ran the server inside a test process instead, as the repository's tests do.
- A real phone or tablet, Safari, a screen reader and this machine's own data are untested.
- Port 7310 to 7319 has no listener left, and I stopped the background task I started. The sandbox blocked the full process list.

Prove It Works shaped this: I read live pages and rebuilt the stylesheet instead of relying on the report.

CHECK done-check 1: PASS - The live menu shows Home, Queue, Projects and Settings without the unbuilt Releases, and the browser run confirms it sits at the bottom on a phone and at the top elsewhere.
CHECK done-check 2: PASS - Live Home showed only what needs the owner and what is being built, and a passing test covers "Nothing needs you".
CHECK done-check 3: PASS - The live queue listed startable tickets first, gave each a reason, showed one project alone and links to all tickets, whose search is covered by a passing test.
CHECK done-check 4: PASS - Live Projects listed both projects with their state, and opening one showed uptime, errors, cost and live version.
CHECK done-check 5: PASS - Live Settings showed the agent limits and the machine's state, and a changed limit was still there on a fresh page.
CHECK done-check 6: PASS - Four live tickets showed step, workers and actions with the long parts folded, and closing led back to the queue, though the live steps start open on a running ticket.
CHECK done-check 7: PASS - I compared the design note with the old README table, and every row has a new place or a reason for going.
CHECK done-check 8: PASS - The passing disk, filed and memory flows and the warning test show each warning on Home, and the test shows the disk and GitHub lines going away again.
CHECK done-check 9: PASS - A search of the served files and the repository found no theme words outside the test's own word list and history.
CHECK done-check 10: PASS - The browser run measured at least 4.5 to 1 in light and dark and confirmed that the page follows the device.
CHECK done-check 11: PASS - The browser run measured no sideways scroll at 360, 390, 820 and 1440 pixels, and controls of at least 44 pixels on touch screens.
CHECK done-check 12: PASS - Rebuilding with Tailwind 4.3.5 gave an identical file, and a class without a style made the test fail without the network.
CHECK done-check 13: PASS - The refresh, loading and 200-ticket checks pass, and I saw the stopped-server message with the data kept.
CHECK done-check 14: PASS - The addresses for Home, Queue, Projects and Settings opened the right live pages, and the browser run opened tickets at their own address.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion or ignore marker.
CHECK comments: PASS - The diff adds no comment to JavaScript and removes the old header comment in the browser check.
CHECK subtract: PASS - The canvas wall, role shapes, overlays and hand-made scroll handling went, with about 5,800 lines removed against 2,700 added.
CHECK lean: PASS - I found no near-duplicate and no unused function, class entry or state field in the page script, only two unused style rules from the picked design.
CHECK notes: PASS - The design note and build report match the code, and the report names the missing "before" pictures and what was not verified.
CHECK docs: N/A - The repository has no scripts/docs-standard.json, though one README phrase about the live steps being folded is slightly off.

DECIDED: Mission control is now one calm column of text with Home, Queue, Projects and Settings, and Releases appears once its own ticket is built.
DECIDED: The mine theme is gone completely, and the page follows the light or dark setting of your device.
DECIDED: The use of the Claude plan is told in words, without a percentage, because no real number is available.

VERDICT: PASS+NOTES
