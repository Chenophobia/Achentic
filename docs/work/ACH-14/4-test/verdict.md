Verification complete. Repo is clean (I made no edits), my server is stopped, and no process remains on port 7160.

## What I ran

- `sh scripts/gates.sh` → **exit 0** (no-comments gate clean; 240 tests pass, 0 fail).
- Started mission-control on port 7160 against a fresh demo home and exercised the new `GET /api/apps/<project>/tickets/<id>/log` endpoint directly over HTTP for done-checks 1, 2, 5, 7, 8.
- Read `.verify-evidence/orchestrator-drive.txt` for the browser-only done-checks (3, 4, 6, 9): the orchestrator's real headless run reports **all 30 flows PASS, including `live-log` at 1440/1100/390**.
- Read the full diff (`transcript.mjs`, `data.mjs`, `crew.mjs`, `server.mjs`, `index.html`, tests, flows), the design note and build report.

## What I found

**Live, over HTTP:**
- DC1: `/log` returns `{at, who, text}` only, oldest-first (lexically sorted), `who` ∈ {orchestrator, role word, helper description}; `after=` returns only strictly-newer steps; `after=<future>` → empty; unknown ticket → 404. Text max length observed 64 (≤160). Cap-200 (newest 200) proven by the 250-line unit test.
- DC2: no tool output leaks — the demo fixture plants a `LEAK-CANARY-7` tool-result and a `SECRET_FILE_CONTENTS` result; neither appears. `useLines`/`describe` read `tool_use.input` only; `saidLines` reads assistant text only.
- DC5: `?run=verifier:1` returns that run's own steps (`who: verifier`) merged with orchestrator lines.
- DC7: LJA-7 and LJA-9 (built concurrently in the fixture) each show only their own steps.
- DC8: `?run=builder:99` (unknown) returns orchestrator lines + a "was not found" note; the unit test covers a building ticket whose live session is missing the same way.

**Browser-only (from the orchestrator's evidence + code read):** DC3 (3s poll only while panel open and `status==='building'`, stops on close — confirmed by the client guard in `pollLive` and server-side building gate), DC4 (scroll-stick + Jump-to-newest), DC6 (Activity last-5 steps + crew, click opens the Live section — `now().log = liveMerge(...).slice(-5)`), DC9 (390px, `-webkit-line-clamp:2`) all pass in the orchestrator's real run.

**Code vs. claims:** design and report are accurate. The "re-parse every 3s" bug they describe is really fixed — `stepsIn` caches by `mtime:size` and the test proves an appended step is still picked up while `who` is re-applied per call. `liveRole` replaces a map `data.mjs` would otherwise duplicate; `renderDetail`'s local `member` renderer is gone, replaced by the shared `memberRow`; one `stepList`/`stepRow` serves Live, Show-log and Activity. `liveAction`/`now.action` is correctly retained — still used by the card hover (index.html:1152) and the panel's "last action" line (index.html:969), a different job from the full log.

No `any`, no non-null/type assertions, no `ts-ignore` (all JS). No comments added to any gated dir (`orchestrator`/`sensors`/`intake`/`mission-control`); the only added comments are three lines in `tools/verify/flows.mjs`, which the no-comments gate deliberately excludes and which match that harness file's established self-documenting convention.

## What I could not check

The browser flows themselves — headless Chrome cannot start in this sandbox, so DC3/4/6/9 rest on the orchestrator's `.verify-evidence` run plus my read of the render/poll code, not my own browser observation.

## Notes (non-blocking)

- The `after` cursor compares ISO timestamps lexically; two steps sharing the exact same millisecond as the cursor can be skipped. The design flags this and accepts it as consistent with the codebase's sort conventions. Real, minor, acknowledged.
- Comments were added to `tools/verify/flows.mjs`; permitted here by CLAUDE.md's scoping and the gate, and conventional for that file.

CHECK done-check 1: PASS - I fetched `/log` live and saw the `{at,who,text}` shape, oldest-first order, working `after=`, the 404, and the 200-cap under test.
CHECK done-check 2: PASS - the planted LEAK-CANARY/secret tool outputs never appear and observed text length stayed well under 160.
CHECK done-check 3: PASS - the orchestrator's live-log flow passed at all widths and the client only polls while a panel is open and the ticket is building.
CHECK done-check 4: PASS - the orchestrator's live-log flow drove scroll-up, saw Jump-to-newest appear, clicked it and returned to the bottom.
CHECK done-check 5: PASS - `?run=verifier:1` returned that run's own steps live and the orchestrator flow exercised the Show log control without polling.
CHECK done-check 6: PASS - Activity carries each running ticket's crew and last-five steps (`liveMerge(...).slice(-5)`) and the flow opened the Live section from an Activity click.
CHECK done-check 7: PASS - LJA-7 and LJA-9 logs each showed only their own content when fetched live.
CHECK done-check 8: PASS - an unknown/missing run returned orchestrator lines plus a "was not found" note, live and under test.
CHECK done-check 9: PASS - the orchestrator's live-log-390 flow passed and the CSS clamps a step to two lines.
CHECK typing: PASS - the change is all JS/HTML and adds no any, assertion, non-null or ts-ignore.
CHECK comments: PASS - no comments land in any gated dir; the only added comments are in `tools/verify/flows.mjs`, which the repo's standard (CLAUDE.md scope + the gate) permits and conventionally uses.
CHECK subtract: PASS - it deleted `renderDetail`'s local member renderer, folded the stage→role map into one exported `liveRole`, and reused one `stepList`/`stepRow` across Live, Show-log and Activity.
CHECK lean: PASS - no near-duplicate of `liveAction` (still used by card hover and the panel's last-action line, a different job) and no dead code left by the change.
CHECK notes: PASS - the design note and build report, including the cache bug-fix, match what the code does.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
