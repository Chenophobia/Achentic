# ACH-6 report

## What changed and why
The sixth chamber now says Done, groups merged and done-earlier tickets by project (newest-finished
first), shows each group's ticket count and all-time cost with a tooltip, caps bars at 4 in All / 12
on one project's tab, and replaces "+N more" with a per-group "+N earlier" that chooses that
project's tab. The top line reads "N finished · $X in total"; the 7-day figure stays only in the
status line. `data.mjs#overview()` gives every app a `total` (`cost(runs, Infinity)`, same shape as
`today`/`week`). The Overview card and the tickets-by-phase bar say "Done" since both read the one
`PH` array; the legend's "gold bar in Maintain" now reads "in Done". Docs brought up to date:
`08-phases.md`, `mission-control/README.md`, `05-unverified.md`; the Maintain phase keeps its name.
Removed or simplified: the hand-rolled `+N more` button (manual `createElement`/`appendChild`/
`remove`) — each group's "+N earlier" is now part of its own HTML row, so the chamber uses one
`sync()` call instead of `sync()` plus an imperative DOM patch.

## How I proved it
`sh scripts/gates.sh` — green, 167 tests, exit 0. New `mission-control/test/done.test.mjs`:
`overview()`'s `total` sums every run across tickets and roles, zero for a project with none (step
6); `doneGroups` — the page's real function, loaded into the `vm` sandbox in `test/support/dom.mjs`,
not a copy — orders two projects by newest finished ticket, caps bars for All and for one project,
and keeps a done-earlier ticket after merged ones in its group (step 8); `story()` and
`overviewCard()` render "Done", never "Maintain" (step 1). Extended `mission-control.test.mjs`'s
page-text test for the `PH` array and the legend sentence. Extended `demo-home.mjs` so
learn-japanese has 6 merged tickets and achentic-tools has 2, per the done-check; checked against a
built demo home with a one-shot script that starts the real server and reads `/api/overview` and
`/api/apps/<name>/tickets` — counts and totals matched (learn-japanese 6 merged + 1 done earlier,
$65.60 total; achentic-tools 2 merged, $16.75 total).

## Gate failures and how I resolved them
`done.test.mjs` failed twice before it was green, both test bugs: an array crossing the `vm`
boundary compared unequal to a plain array under `assert.deepEqual` (cross-realm prototype) — fixed
by spreading before `.map()`; a fabricated `overviewCard` fixture was missing `now: []`, added.
`sh scripts/gates.sh` itself never failed.

## Not verified
No headless Chrome here, so the chamber's actual drawing — scroll-inside-itself behaviour, the
1440/1100/390px ellipsis, a merge riding in live — is read from the CSS and code, not seen. The
orchestrator's later `tools/verify/drive.mjs` run, saved to `.verify-evidence/orchestrator-drive.txt`, is the real check for that.
