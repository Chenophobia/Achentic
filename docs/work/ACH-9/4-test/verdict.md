All checks done. Nothing I started is still running (the server never launched — approval-gated — so no process to stop). Here's my verdict.

---

## Independent verdict — ACH-9 (Show each project under its GitHub repository name)

### What I ran
- `sh scripts/gates.sh` → **exit 0**, 186 tests pass (was 178).
- `node --test mission-control/test/project-title.test.mjs mission-control/test/data.test.mjs` → 11 pass, including the four `repoTitle` cases and four page-level cases.
- Built the demo home (`node mission-control/test/support/demo-home.mjs …`) and called `overview(home, claudeHome)` — the exact value `server.mjs:145` serves at `/api/overview`. Result: `learn-japanese -> Learn-Japanese-Anki`, `achentic-tools -> achentic-tools`.
- Exercised `repoTitle` directly against freshly-made repos: HTTPS `.git`, SSH `.git`, `ssh://…`, plain (no `.git`), no-origin, and a missing repo.
- Read the whole diff, the CSS for the tab row, the design note and the build report.
- No browser (sandbox): the pixel-layout half of done-check 3/5 I read from code only. No `tools/verify/drive.mjs` exists; no `scripts/docs-standard.json` exists.

### What I found
- **Done-check 1** holds on a run: title is the last path segment of `remote.origin.url`, `.git` stripped, both URL forms, capitals kept; missing/no-origin falls back to the folder name. `git()` swallows errors to `""`, which the fallback handles.
- **Done-check 2** holds: `repoTitle` calls only `git config --get remote.origin.url` locally — no network.
- **Done-check 3**: every display site the ticket lists uses the title — tabs, Done-chamber groups, Overview cards + activity feed, All-tickets Project column + header, ticket cards, Needs-you ticket and error rows, role tooltip, status line, ticket panel (loading and loaded) and its hover tooltip. Proven by running the page's own `cardItem`/`overviewCard`/`renderTabs` and by the diff for the rest. The browser render at `--live` I did not see.
- **Done-check 4**: every identity path keeps the folder name — `data-app`, `data-more-app`, `data-ov-err`, `data-open`, `keyOf`, `api()` paths, `appDot`/`needsCountFor`, and `S.watch` keys. The page test asserts `data-app="learn-japanese"` and the sync key stay the folder name while the text shows the title.
- **Done-check 5**: read from CSS only — `#tabs{overflow:hidden}`, `#tabs .in{overflow-x:auto;white-space:nowrap}`, `.tab{flex:none;white-space:nowrap}`, and `.pj`/`.dnm`/tab-label carry `text-overflow:ellipsis`. A long title widens/scrolls inside its own tab or truncates; it does not push the bar. Not seen at 1440/1100/390 px.
- **Typing/comments**: plain `.mjs`/`.html`; the change adds `?.`/`??` only, no `any`, no assertion, no `ts-ignore`; no JS comments (no-comments gate green).
- **Subtract/lean**: purely a display-string substitution plus one `title` field and one `titleFor` helper — nothing became dead or redundant, so nothing could be removed. No near-duplicate.

### Notes (non-blocking)
- Two idioms render the title: `titleFor(appName)` where only the name is in scope, and `app.title ?? app.name` at three sites (`overviewCard`, `renderTabs`, `renderOverview`) where the app object itself is in scope. Both are correct, and the inline form avoids a redundant `S.apps.find`, so each is locally the leaner choice — but the design note's "swap `titleFor` in at every spot" slightly overstates the uniformity. Behaviour matches the claims.
- The browser-rendered half of done-check 3 and all of done-check 5 were read from code, not seen; the orchestrator's drive is expected to cover that, as the report states.

### What I could not check
The live page in an actual browser (`--live`, title shown rendered, tab widths at three sizes) — no browser in the sandbox. `/api/overview` over HTTP as a running server — start was permission-gated, so I drove the identical `overview()` code path directly instead.

CHECK done-check 1: PASS - a run of `overview()` and the four `repoTitle` tests show the title is the origin's last path segment without `.git` for both URL forms, with folder-name fallback on no-origin and missing repo.
CHECK done-check 2: PASS - `repoTitle` reads only `git config --get remote.origin.url` locally, no network.
CHECK done-check 3: PASS - every listed site uses the title, proven by running the page's own `cardItem`/`overviewCard`/`renderTabs` and by the diff for the rest; the browser render was read from code only.
CHECK done-check 4: PASS - the diff and the page test show `data-app`, `keyOf`, `api()` paths and `S.watch` keys all keep the folder name while only the shown text changes.
CHECK done-check 5: N/A - tab layout at 1440/1100/390 px is browser-only; read from the CSS (`overflow-x:auto`, `flex:none`, `text-overflow:ellipsis`) but not seen rendered.
CHECK typing: PASS - the change adds only `?.`/`??` in plain JS, no `any`, non-null assertion, unsound assertion or ts-ignore.
CHECK comments: PASS - no comment added to any JS/HTML; the no-comments gate is green.
CHECK subtract: PASS - nothing could be removed because the change is a display-string substitution plus one added field and helper, and no code path became redundant.
CHECK lean: PASS - `titleFor` is the single small helper, used widely; no near-duplicate and no dead code left.
CHECK notes: PASS - the design note and report describe the code accurately, aside from slightly overstating that `titleFor` is used at every site.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
