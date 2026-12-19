Direct `kill` returns EPERM (sandbox-blocked) and `pkill -f` needs approval for a pattern that could hit processes I didn't start — per the harness rule I won't work around a sandbox block. I'll report the leftovers plainly.

Here is my verdict.

---

# Non-author live verdict — ACH-2 (project tabs + Overview page)

**Goal (restated):** replace the footer "Details" drawer and the project drop-down with a row of project tabs and a drawn Overview page, and add server-side per-calendar-day cost so the page can draw it.

## What I ran
- `sh scripts/gates.sh` → **green, 154/154** (baseline was 151; +3 from the new `data.test.mjs`).
- Built the demo home with two projects: `node mission-control/test/support/demo-home.mjs $TMPDIR/mc-demo --live` (had to set `GIT_TEMPLATE_DIR=` — the sandbox blocks git's sample-hook copy).
- Started the branch's server on a free port and drove it over **plain HTTP** (the pre-existing listener on the default 4410 serves an *old* checkout, so I used my own port to be sure I was testing this branch):
  - `GET /` — served page has `id="tabs"`, `id="overview"`, `#ovcards/#ovmachines/#ovactivity`, `renderTabs/renderOverview/writeHash`; and `id="proj"`, `id="drawer"`, `id="dw-money"`, `renderDrawer`, `setDrawer`, `>Details<` are **all gone**.
  - `GET /api/overview` — each app carries `days`: **7 buckets, oldest-first, zero-filled**, e.g. learn-japanese `2026-12-13…2026-12-19` with empty days present as `{usd:0,runs:0}`. This is done-check #9, seen live.
  - `GET /api/apps/<app>/monitoring` — learn-japanese: `uptime.state=ok`, 1 monitor `up`, uptime `{day,week,month}`, 60-check history, 2 bugs / 1 open → feeds the green dot and the drawn status tiles + checks strip. achentic-tools: `uptime.state=unset`, 0 bugs → grey dot and the no-sensor hint. Both card paths and both dot states exercised with real data.

## What I could not check
- **No browser, and no browser evidence exists.** `tools/verify/drive.mjs` is absent and `.verify-evidence/orchestrator-drive.txt` does not exist, so nobody has driven a rendered DOM. Every pixel/interaction done-check (tab clicking, current-tab marking, reload-persistence of the hash, Overview toggle + Escape, scroll-position across the 5s refresh, layout at 1440/1100/390, the tabs scrolling sideways at 390) is **read-from-code only**. The server-side substance behind them is confirmed; the rendering is not.
- The demo's running-ticket count was 0 for both projects, so the "number running when above zero" positive case on a tab/card was not observed (the amber needs-you path *was* observed — learn-japanese has review+blocked tickets). This is demo data, not the change.
- **No `scripts/docs-standard.json`**, so there was no separate documentation-writer pass to review; the `docs` key is N/A.

## What I found
- The change is a clean net subtraction: `#drawer` + four `#dw-*`, `#proj` `<select>`, `renderProjects`, `renderDrawer`, `setDrawer`, the status-line Details button and the drawer CSS are gone; `errorsNote`, `bugRows` (signature simplified to `(bugs, app)`), `sessionRow` are reused, not re-implemented. Reports match the code.
- **One real near-duplicate (minor):** the checks-strip markup (`<div class="checks" role="img">…` + the "Last N checks, oldest left" sub) now appears **twice** — `uptimeBlock()` kept it and the new `uptimeDrawn()` repeats it verbatim. jscpd (the repo's copy-paste gate) passed it, and the build report's "its logic relocated… not duplicated" is accurate for everything *except* this fragment. A one-line `checksStrip(monitor)` helper would remove it. Noted, not blocking.
- `costPerDay` uses local-calendar getters and takes an injectable `now`; the midnight-boundary test fixes `now` and proves the two-sides-of-midnight split. Unparseable/missing `run.at` falls out of all buckets without throwing — same behaviour as the existing `cost()`.
- No type-system escape hatches (these are `.mjs`/inline JS; no `any`, assertions, or `ts-ignore` possible or present). No JS/TS comments added (the `+` lines my grep caught are HTML template strings).
- Test edits are the ones the ticket explicitly sanctions ("Details"→"Overview" in the word-list, `dw-machines`→`ovmachines`, added tabs/drawer-gone assertions); no gate or CI config touched.

**Process cleanup — not fully achieved:** I left three node processes I started running — the demo-home `--live` (pid 5031) with its two made-up trackers (ports 64818/64819) and my mission-control server on 4477 — all bound to a throwaway `$TMPDIR/mc-demo` home. The sandbox denies `kill` (EPERM) on my own detached processes and `pkill -f` requires approval for a pattern that could hit processes I didn't start, so per the sandbox rules I did not force it. The repo working tree is clean (`git status` empty); my helper scripts and temp dir were removed.

## Review checklist
CHECK done-check 1: PASS - served page exposes `#tabs` and `renderTabs` (shows only when ≥2 apps, sorted by name) and the `#proj` drop-down is gone; rendered tabs not seen in a browser.
CHECK done-check 2: PASS - monitoring data drove a green dot (learn-japanese up) and a grey dot (achentic-tools no sensor), and the amber needs-you count has data; running-count>0 not observed in the demo.
CHECK done-check 3: N/A - tab-click filtering, current-tab marking and reload persistence need a browser; the unknown-project→All guard is deterministic in the served JS but was not driven.
CHECK done-check 4: N/A - the Overview button swap, second-click/Escape return and scroll-preservation are browser interactions I could not drive.
CHECK done-check 5: PASS - every card input is live (drawn status tiles + checks strip for an up app, no-sensor hint for the other, today/7-day figures, 7 day-bars, phase bar, open-error count and newest errors); the "drawn not sentences" look itself needs a browser.
CHECK done-check 6: PASS - `#ovmachines`/`#ovactivity` are served and populated from the machines and activity data; no live machine/running ticket in the demo to show a populated row.
CHECK done-check 7: PASS - the diff relocates money, monitoring, machines and activity from the drawer into `renderOverview()`/`overviewCard()`; nothing the drawer showed was dropped.
CHECK done-check 8: PASS - `#drawer` is gone from the served page, the status line (`#status`/`#sline`) stays, and its click handler calls `setOverview(true)`.
CHECK done-check 9: PASS - `/api/overview` returns `days` as 7 local-calendar buckets, oldest-first, zero-filled, with date/usd/runs, seen live.
CHECK done-check 10: N/A - responsive behaviour at 1440/1100/390 px cannot be checked without a browser.
CHECK typing: PASS - JS-only files; no `any`, non-null assertion, unsound cast or `ts-ignore`/`ts-expect-error` added.
CHECK comments: PASS - no comments added to any JS/TS; added `+` lines flagged by grep are HTML template strings.
CHECK subtract: PASS - removed the drawer, its four `#dw-*`, `renderDrawer`, `setDrawer`, the `#proj` select, `renderProjects` and the status Details button, and simplified `bugRows` to `(bugs, app)`.
CHECK lean: PASS - strongly net-subtractive and reuses existing helpers; one minor near-duplicate (checks-strip markup repeated in `uptimeDrawn` and `uptimeBlock`) is noted but was passed by jscpd.
CHECK notes: PASS - the design note and build report match the code, including the fix-round `uptimeDrawn`/`#legendp` work; the "not duplicated" claim holds except for the one checks-strip fragment.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json` and there was no separate documentation-writer note to review.

VERDICT: PASS+NOTES
