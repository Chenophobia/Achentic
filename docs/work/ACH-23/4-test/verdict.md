# Independent verdict — ACH-23 (reload an open mission-control tab when the server's build changes)

## What I ran
- `sh scripts/gates.sh` → **gates: ok, 304/304** (was 294; +10 new tests).
- `node --test mission-control/test/build.test.mjs mission-control/test/reload.test.mjs` → 9/9 pass.
- Read `.verify-evidence/orchestrator-check.txt`: the orchestrator ran `node tools/verify/drive.mjs all` **outside** the sandbox → **39/39 flows PASS**, including `reload` and `reload-guard` at 1440/1100/390. I could not run `drive.mjs` myself (headless Chrome will not start in this sandbox, as expected).
- Read the full diff (10 files), the ticket, the design note and the build report.
- Checked ports 7160–7169: nothing left listening; I started no server (the test harness closes its own via `after()`).

## What I found
- **The mechanism matches the notes.** `/api/workforce` now returns `build: {hash, startedAt}`; `hash` is a 12-char sha1 of `public/index.html`'s bytes (the same file the `/` route serves fresh each request, so hashing per poll is consistent with the existing no-cache page read, not a new pattern). The page keeps the first build as `S.build`, reloads on a hash mismatch unless `#dnote` holds text or a `confirm` is open, caps reloads at once per 60s via `sessionStorage`, and reopens `{app, sel}` after reload. Decision compares hash only, not start time — justified in the note (launchd restarts on every publish).
- **Done-checks hold on the running app** per the orchestrator's captured run: project/hash/panel survive the reload (`reload` flow), `cache-control: no-store` re-asserted, the bar shows + blocks while the note holds text then reloads once cleared, and the bar sits below `#acts` (geometry assert `barTop >= actsBottom`) at all three widths.
- **Subtract/lean:** genuinely additive feature, nothing to remove — honest. The bar reuses the existing `--top`/`--tabsh` height-sync via a new `--barh`, not a second mechanism. Minor: `reopenPending.app` is stored but unused on restore (the app comes back from the kept `#<project>` hash); harmless, not worth a change.
- **Typing:** plain `.mjs`/inline JS, no TypeScript. No `any`, non-null assertion, `ts-ignore`/`ts-expect-error`, or unsound assertion added (grep of the `+` diff: none).
- **Comments:** the only JS comment added is two lines in `flows.mjs`'s existing ctx-contract header documenting the new `setBuild` method. CLAUDE.md scopes the no-comment rule to `orchestrator/` and `sensors/`; `tools/verify/flows.mjs` is a fully comment-documented contract file, and the addition keeps that contract accurate. In-convention, allowed.

## What I could not check
- **Done-check 5 (no re-auth on reload):** sound by inspection (the `HttpOnly` `mc` cookie survives a `location.reload()`, and nothing clears it), but not driven — the verify harness always runs tokenless, so neither my run nor the orchestrator's exercises auth. Author acknowledges this.
- **"Confirmation is open" branch:** `window.confirm` blocks the thread, so no poll can drive it in a real browser; a unit test proves the flag is set during the call and the pending build retries on close. Not a real-dialog flow — acknowledged.

CHECK done-check 1: PASS - `/api/workforce` carries `build.hash` (12-hex sha1 of index.html) plus `startedAt`, proven by build.test.mjs and the page adopting it as `S.build`.
CHECK done-check 2: PASS - the `reload` flow shows the tab reloads on a hash change and comes back with the same project, hash and ticket panel at all three widths.
CHECK done-check 3: PASS - the `reload-guard` flow shows the bar appears and no reload happens while `#dnote` holds text, then the reload fires once the text is cleared.
CHECK done-check 4: PASS - the once-a-minute cap is proven by the clock-driven unit test, and `applyBuild` runs only after a successful poll so a silent server changes nothing.
CHECK done-check 5: N/A - the reload keeps the `HttpOnly` cookie by inspection, but the tokenless verify harness drives no auth, so no run confirmed it.
CHECK done-check 6: PASS - the `reload` flow re-fetches `/` after the reload and asserts `cache-control: no-store`.
CHECK done-check 7: PASS - the `reload-guard` geometry assert (`barTop >= actsBottom`) passed at 1440, 1100 and 390.
CHECK typing: PASS - plain JS, and the `+` diff adds no `any`, non-null assertion, unsound assertion or ts-ignore.
CHECK comments: PASS - the only added JS comment documents the new `setBuild` ctx method in flows.mjs's existing contract header, a file CLAUDE.md does not restrict.
CHECK subtract: PASS - a net-new feature with no prior half-built version; the report names nothing to remove and reuses the height-sync pattern instead of adding a second.
CHECK lean: PASS - no near-duplicate of existing code and no dead code (gates found no unused files/exports); only nit is the unused `reopenPending.app`, which is harmless.
CHECK notes: PASS - design note and build report describe the real code, including the hash-not-start-time decision and the two undriveable paths.
CHECK docs: N/A - the repository has no scripts/docs-standard.json.

VERDICT: PASS+NOTES
