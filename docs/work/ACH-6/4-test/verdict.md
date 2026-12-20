I have everything needed. No processes of mine are running; none of my server/write attempts succeeded (all hit permission prompts I can't self-grant), so verification rests on the gates run, the test suite driving the page's own functions, the route passthrough, and the diff.

## What I ran
- `sh scripts/gates.sh` → **green, exit 0, 167 tests pass** (typecheck, lint/format, no-comments, unused, duplication, tests all pass).
- `git diff master...HEAD` over `mission-control/`, `docs/`, read in full.
- Read `tickets/ready/ACH-6.md`, the design note, the build report, and the three doc edits.
- Built the demo home (`node mission-control/test/support/demo-home.mjs`) to confirm counts, then tried to drive `/api/overview` and the page over localhost HTTP. The server-start and scratch-file writes each required an approval the sandbox would not auto-grant, so I could not observe the live server myself. `tools/verify/drive.mjs` does not exist and `.verify-evidence/` is absent, so there is no orchestrator browser run to read yet. Visual/responsive/live-DOM steps were read from code, as the author stated.

## What I found
- **API path is sound.** `server.mjs:158` returns `overview(...)` verbatim; `data.mjs:334` adds `total: cost(runs, Infinity)`, and `cost` sums every run with `Date.now() - at < Infinity` (always true), giving `{runs, usd}`. `done.test.mjs` proves `total` counts every run across tickets and roles (busy → `{runs:3, usd:7.75}`) and is `{runs:0, usd:0}` for a project with no runs. Steps 6/7 logic confirmed.
- **Grouping logic is tested against the real page function.** `done.test.mjs` loads the page's own `doneGroups` into the `vm` sandbox (not a copy) and proves project order by newest-finished, the 4-vs-12 cap, `+N earlier`, and done-earlier tickets listed after merged (steps 2/3/4/8).
- **"Maintain" never renders.** The only surviving occurrence in `index.html` is the internal data key `p.Maintain` (line 904); the shown label is `PH[5]` = "Done" everywhere (heading, All-tickets Phase column, ticket panel Phase figure and 6th section header, phase bar, legend). `PHASES`/`Maintain` keys in `lib/` stay, which the ticket explicitly permits (step 1).
- **Top line and status line (step 5).** The chamber `.vl` now reads "`N` finished · `$X` in total" with no 7-day figure; the bottom status line keeps the 7-day cost (`index.html:761`). Diff-proven.
- **Live re-render (step 10).** `sync()` calls `setH` which replaces a group's `innerHTML` when its html string changes, so a newly-merged ticket redraws into its group — matches the design note's claim. Read from code, not seen in a browser.
- **Subtracts before adding.** The hand-rolled `+N more` button (`createElement`/`appendChild`/`remove`) is gone; `+N earlier` is folded into each group's own HTML row, so the chamber uses one `sync()` call. `.barsg`, `.morebars`, `MAX_BARS` are all still in use; the old flat-merged render path is fully replaced, no dead remnant. No near-duplicate grouping (the lib-duplication shape was explicitly rejected).
- **No escape hatches, no comments.** JS/`.mjs`; the diff adds no `any`, assertion, `ts-ignore`, or JS/TS comment (grep hits were README prose and one string literal).
- **Notes match code.** Design note and report describe the real behavior, including the removed imperative button and the cap values.
- **Author's doc edits are accurate** (README chambers/overview rows, `08-phases.md` note, `05-unverified.md` approximations) and consistent with the code.

## What I could not check
- No browser: the pixel rendering of steps 1–5, the 1440/1100/390px ellipsis and no-overlap and scroll-inside-itself (step 9), and a live merge actually drawing in (step 10) were read from CSS/code only. The orchestrator's later `drive.mjs` run is the real check for those.
- I could not hit the live `/api/overview`; the API conclusion rests on the `overview()` test plus the one-line route passthrough.

CHECK done-check 1: PASS - `doneGroups`/`story`/`overviewCard`/`PH` tests and a grep prove the page shows "Done" and renders "Maintain" nowhere (the surviving `p.Maintain` is an internal key).
CHECK done-check 2: PASS - `done.test.mjs` proves one group per finished project, newest-finished project first, with name/count/total on the first line.
CHECK done-check 3: PASS - the test proves 4 bars in All, newest first, and `+N earlier` carrying the project; the bar `data-key` + `+N earlier` click handler are diff-proven; pixel render read from code.
CHECK done-check 4: PASS - the test proves a single group capped at 12 with `+N earlier` when one project is chosen, and the handler opens All tickets on that project.
CHECK done-check 5: PASS - diff shows the top line reads "N finished · $X in total" with no 7-day figure and the status line retains the 7-day cost.
CHECK done-check 6: PASS - `overview()` test proves `total` counts every run of every ticket/role and is zero with none, and the route serves it unchanged.
CHECK done-check 7: PASS - `TOTAL_TIP` is attached as `title=` on the chamber total, each group figure, and the overview-card total in the diff.
CHECK done-check 8: PASS - the test proves a "done" ticket is counted and listed after the merged ones in its group.
CHECK done-check 9: N/A - no browser in the sandbox, so the ellipsis, no-overlap and scroll-inside-itself behaviour were read from CSS only, not seen.
CHECK done-check 10: N/A - could not run a browser; the live re-render path (`sync`→`setH` innerHTML swap) was read from code, not observed.
CHECK typing: PASS - JS/`.mjs` only; the diff adds no `any`, non-null/unsound assertion, or `ts-ignore`/`ts-expect-error`.
CHECK comments: PASS - the diff adds no comment to any JS/TS file.
CHECK subtract: PASS - the imperative `+N more` button and its manual DOM patching were removed and folded into each group's HTML, leaving one `sync()` call.
CHECK lean: PASS - a single `doneGroups` function with no near-duplicate, the old flat-merged path fully replaced, and no dead code (`.barsg`/`.morebars`/`MAX_BARS` still used).
CHECK notes: PASS - the design note and build report accurately describe the grouping, caps, removed button and all-time total the code implements.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`, so no documentation-writer pass applies (the author's own README/`08-phases`/`05-unverified` edits are accurate and consistent).

VERDICT: PASS+NOTES
