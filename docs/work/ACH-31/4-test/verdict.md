Verification complete. Everything passes; no stray processes or ports remain. Here is the verdict.

---

# Independent verdict — ACH-31

## What I ran
- `sh scripts/gates.sh` → **exit 0**, green.
- `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` → **329 pass, 0 fail** (report claims 329; confirmed).
- Project check: read `.verify-evidence/orchestrator-check.txt` (the orchestrator's out-of-sandbox run) → **drive: 42 flow(s) passed, exit 0**. I could not run `node tools/verify/drive.mjs all` myself because it opens headless Chrome, blocked in this sandbox as expected.
- Read the full diff (`master..HEAD`), the ticket, design note, build report, `orchestrator/README.md`, `docs/05-unverified.md`.
- Static scans of the diff for added JS comments and type escape hatches; process/port sweep after my runs.

## What I found
The change is tight and subtracts before it adds. `portEnv` loses its `CLAUDE_CONFIG_DIR` branch, `attemptConfig` loses `attemptClaudeHome` and its `mkdirSync` — so the orchestrator's own `CLAUDE_CONFIG_DIR` falls through `{...process.env}` for free. The diff confirms this directly. `reapByCwd` gains `before`/`orphansOnly` through a single shared `eligible()` closure rather than a parallel copy of the walk, which is the leaner choice. The worktree path is genuinely untouched (`endAttempt` called with no options → reaps everything, old behavior).

Done-checks are proven by the test layer, which is the running artifact for this orchestrator-logic ticket: the two pipeline tests drive a real run end-to-end and assert all four env vars reach the stand-in agent in both the one-at-a-time and worktree paths; the `reapByCwd` orphan test spawns a real pre-existing orphan, a live-parented child, and a fresh detached orphan under one dir and shows only the fresh orphan is killed and named in the log — exercising `parentOf`'s macOS `lsof -FpR` branch for real on this host.

Code matches the notes: `parentOf` Darwin uses the `lsof` `R` field as described, `handle` snapshots before the attempt and passes `orphansOnly: true`, and the "Removed or simplified" sections are accurate. No near-duplicates, no dead code (knip is green), no `any`/assertion/`ts-ignore`/comment added (pure `.mjs`).

The `tickets/ready/ACH-32.md` "deletion" in `git diff master..HEAD` is a divergence artifact, not this branch's doing: the merge-base (`bbf485b`) has no such file and HEAD's single commit never touches it — master added ACH-32 after this branch was cut. Not a finding.

## What I could not check
- That a real `claude -p` keeps a working sign-in through this change — no test starts the real binary (forbidden by CLAUDE.md). Disclosed by the author; provable only by the first real run after merge.
- `parentOf`'s Linux `/proc/<pid>/status` branch is read, not run, here (sandbox + macOS); CI's `ubuntu-latest` exercises it, as it already did for `reapByCwd`'s Linux half.
- The browser-driven project check ran outside the sandbox; I relied on its saved evidence, not my own browser run.

## Review checklist
CHECK done-check 1: PASS - Diff removes the `CLAUDE_CONFIG_DIR` branch in `portEnv` and `attemptClaudeHome`/its mkdir in `attemptConfig`, and the new `proc.test.mjs` case proves the orchestrator's own value passes through and none is set when unset.
CHECK done-check 2: PASS - `portEnv` still sets `ACHENTIC_MC_PORT` (port+1, in range), `ACHENTIC_MC_HOST=127.0.0.1` and a throwaway `ACHENTIC_HOME`; the mission-control-no-4400 test stays and passes without the claude folder, and `mission-control/README.md` states it only reads real session records.
CHECK done-check 3: PASS - `orchestrator.test.mjs` and `parallel.test.mjs` each drive a full run whose stand-in agent records all four env vars in the one-at-a-time and worktree paths, and both assert them; suite green.
CHECK done-check 4: PASS - The `before`/`orphansOnly` test spares a pre-existing process and a live-parented child, ends only the newly detached orphan, and the log line names it; the worktree path still reaps everything (options omitted).
CHECK done-check 5: PASS - `orchestrator/README.md` now lists each env change with its reason, and `docs/05-unverified.md` corrects ACH-25's entry with the observed "Not logged in" failure plus a new entry stating no test starts the real `claude`.
CHECK typing: PASS - Change is pure `.mjs`; diff scan finds no `any`, non-null assertion, unsound cast, or `ts-ignore`/`ts-expect-error`.
CHECK comments: PASS - Diff scan finds no comment added to any `.mjs` file.
CHECK subtract: PASS - `attemptClaudeHome`, its `mkdirSync` and the `portEnv` branch were deleted outright, and `reapByCwd` was extended via one shared `eligible()` closure, not a copied walk.
CHECK lean: PASS - No near-duplicate of existing code; `pidsSnapshot` and `parentOf` are both used, and knip (in green gates) finds no dead export or file.
CHECK notes: PASS - Each concrete claim in the design note and report (lsof `R` field, snapshot-before-attempt, worktree path untouched, counts) matches the code and my runs.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`, so no separate documentation pass applies.

VERDICT: PASS+NOTES
