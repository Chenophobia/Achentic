I have everything needed. The sandbox blocks `ps`, but this session started no server — only the gates run and the test run, both completed. The author's stray pid 2008 (port 4400) is from their build and is theirs to stop; I did not touch it.

---

# Independent verdict — ACH-24

## What I ran
- `sh scripts/gates.sh` → **exit 0**, `gates: ok`, 306/306 tests.
- `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` → **306 pass, 0 fail**.
- Read `.verify-evidence/orchestrator-check.txt` — the orchestrator's `node tools/verify/drive.mjs all` outside the sandbox: **42 flows passed**, including `merging-1440/1100/390` and `done-1100` (the flow its rejection round targeted).
- Read the full diff, the design note, the build report, the `docs/05-unverified.md` correction, and the live rendering code in `mission-control/public/index.html` and `mission-control/lib/data.mjs`.

I could not open a browser myself (headless Chrome cannot start in the sandbox, as the ticket states), so the "on the running app" evidence for the visual done-checks is the orchestrator's sanctioned run, cross-read against the rendering code.

## What I found
- **Done-checks hold.** The fixture (`demo-home.mjs`) gives `achentic-tools` an `orchestrator.json` with `merge: "pr"` and one `merging` ticket `AT-4` with a `pr {number, url}`. `lib/data.mjs:312` maps `merge === "pr"` → `prMerge`, so AT-4 renders the pull-request wording. The new `merging` flow asserts every sub-item of done-check 2 and passed at all three widths in the orchestrator run. Rendering code confirms: `prLine` (index.html:667) emits exactly `Pull request #<n> · waiting for GitHub's checks` with a `target="_blank"` link; the badge is `In pull request` (670); `needs()`/`needsCountFor` (531-543) exclude `merging`; the panel disables Merge and Send back with the reason `GitHub merges it when its checks pass` and leaves Reject enabled (977-978); the story says "gets its own pull request" and drops "on this machine only" for `prMerge` (953); All-tickets appends `#<n>` to the status (900); Deploy (phase 4) counts it, Done (phd5) does not.
- **The real bug is genuinely fixed.** `cardItem()`'s narrow path previously replaced a merging card's whole meta line with the bare status tag, dropping the pull-request number/link at 390px. The fix exempts `merging` from that swap and keeps the header badge, reusing the existing `.tm` span — no new path. Pinned by a new `run-status.test.mjs` test, and `merging-390` passes in the orchestrator run.
- **Second fix (`doneFigure`) is sound and proven.** The orchestrator rejected on `done-1100`; the author traced it to `.dfig` never compacting and added a `doneFigure()` helper (drop cost at `narrow`, drop the word at `micro`), replacing the inline string. `done-1100` now passes. It shares the micro/narrow/full shape with the sixth-chamber `.vl` line (index.html:714) but renders different content for a different element — not a true near-duplicate.
- **Subtract/lean:** the inline `.dfig` string was replaced, not duplicated; `cardItem` narrows existing conditionals. No dead code left behind.
- **Typing:** pure JS/HTML; no `any`, non-null assertion, type assertion, or ts-ignore added. Only `?.`/`??` — sound.
- **Notes/notes match code:** the design note predates the rejection and so omits `doneFigure`; the report covers both rounds accurately.

## What I could not check
- The browser rendering itself — relied on the orchestrator's run, as the ticket directs.
- The author left a stray `node server.mjs` on port 4400 (pid 2008) from their own build; I did not start or stop it. Outside my run.

## One nit (does not fail anything)
`docs/05-unverified.md` says "305 of 305 (304 before this ticket)", but the bug-fix round's `done.test.mjs` test brought the count to **306** (the report correctly says 306). The unverified entry's count is stale by one.

---

CHECK done-check 1: PASS - `demo-home.mjs` gives `achentic-tools` `orchestrator.json` (`merge: "pr"`) and one `merging` ticket `AT-4` with a `pr` number and URL; the `merging` flow rendered it in the orchestrator's run.
CHECK done-check 2: PASS - the new `merging` flow in `flows.mjs` runs at 1440/1100/390 and asserts every listed sub-item, and all three passed in `.verify-evidence/orchestrator-check.txt`, cross-read against the rendering code.
CHECK done-check 3: PASS - two bugs the flow exposed (the 390px card dropping its pull-request line, and the Done heading overflowing at 1100px) are fixed and now pass in the orchestrator run, and the report lists each with what was seen.
CHECK done-check 4: PASS - `docs/05-unverified.md` adds an ACH-24 entry correcting ACH-22's false "the check covers it" claim and stating what this ticket proved (count is stale by one but the correction is complete).
CHECK typing: PASS - the change is JS/HTML only and adds no `any`, non-null assertion, unsound type assertion, or ts-ignore/ts-expect-error.
CHECK comments: PASS - no comments added to TypeScript/JavaScript product code; the `//` lines are in `tools/verify/flows.mjs`, a deliberately documented harness outside CLAUDE.md's `orchestrator/`+`sensors/` no-comment scope, matching the file's established selector-doc convention.
CHECK subtract: PASS - the inline `.dfig` string was replaced by `doneFigure()` and `cardItem` narrows existing conditionals reusing `.tm`; no parallel path or dead code added.
CHECK lean: PASS - `doneFigure` shares a compacting shape with the `.vl` line but renders different content for a different element, so it is not a near-duplicate, and no code is left unreachable.
CHECK notes: PASS - the design note and build report describe the real code, including the post-rejection `doneFigure` fix the report adds.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`, so no post-build documentation pass applies.

VERDICT: PASS+NOTES
