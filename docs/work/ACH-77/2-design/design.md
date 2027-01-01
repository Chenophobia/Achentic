# ACH-77: design

Found: one 150 KB `public/index.html` (styles, canvas mine, panels, script); the server hands out only named files;
14 test files load its script through `test/support/dom.mjs`; `tools/verify/flows.mjs` drives its ids.
Data is complete already: no server route changes.

Shapes: (a) restyle the old DOM: keeps the chambers' structure, cannot give five pages. (b) one inline file with
built CSS pasted in: needs an injecting build step. (c) chosen: `index.html` frame, `page.js`, `page.css` built
by Tailwind from `styles/page.src.css`. Routes are one table of pages, each a fixed skeleton with slots that the
five-second refresh fills, so inputs, folds and scroll survive. Function names the tests use are kept.
Staleness check: every class written in `index.html` and `page.js` must have a rule in `page.css`.
Menu: Home, Queue, Projects, Settings. Releases waits for its ticket. Soft text is neutral-600 in light
(the design's 500 falls below 4.5:1 on the hover ground).

## Where each row of the README table goes
- Top strip: logo stays; agents at work by role and by-hand sessions: Settings. Running count: Home. Role pinning goes (roles are words with their tickets listed). Role history: one "most lately" figure per role.
- Tabs: Queue has project tabs; dot, running count and need count are on each Projects row.
- Needs you: Home. Arrival notice stays.
- Chambers: waiting work, waits and chain: Queue. Under way: Home. Finished with cost and count: All tickets and the project page.
- A ticket: the pop-up, long parts folded.
- Status line: disk, memory, machines: Settings. Cost, uptime, errors: project page.
- Overview: project page (app, version, development copy, money, tickets by phase, errors); machines and activity: Settings.
- Workers: Settings. All tickets: Queue, "All tickets", with search.
- ?: goes, there are no drawings to explain; roles and states are written as words.
- Update bar, warnings, preview waiting page, sign-in: kept (warnings on Home). The update mark covers all three files.
- Queue order: what can start now by number, then the rest, each after what it waits for.
- Claude plan (Settings): room or the restart time, in words, from each project's waiting run.

## Removed or simplified
Canvas wall, carts and sparks, role and crystal shapes, legend, hover tips, role pinning, needs panel, phone bottom
bar of places, Overview/All tickets/Workers as overlays, hand-rolled dialog scroll restore and chrome-height observers.

Files: `mission-control/{public/{index.html,page.js,page.css},styles/page.src.css,server.mjs,README.md}`, its tests,
`tools/verify/{flows.mjs,lib/layout.mjs,drive.mjs}`, `docs/05-unverified.md`.
Risks: the browser flows can only run outside the sandbox (six requests); rewritten tests must keep what the old proved.
