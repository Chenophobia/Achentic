Everything checks out: repo clean, no stray processes, gates green, orchestrator check green, both new test files witnessed passing, wiring traced end to end. Here is my verdict.

---

# Independent verdict — ACH-25

## What I ran
- `sh scripts/gates.sh` → **exit 0**, 313/313 tests pass.
- `node --test orchestrator/test/proc.test.mjs mission-control/test/loopback-guard.test.mjs` → **7/7 pass**, witnessed directly (real `node mission-control/server.mjs` spawn confirming it answers on its assigned port with empty `/api/overview`, not 4400; `reapByCwd` killing a detached session-less child inside a dir while leaving an identical one outside alone; the dual-bind `EADDRINUSE` guard).
- Read the orchestrator's own check at `.verify-evidence/orchestrator-check.txt` → `drive: 42 flow(s) passed`, exit 0 (I cannot run the browser check in-sandbox).
- Read the full diff, both READMEs, `docs/05-unverified.md`, the design note and the build report; traced `portEnv`/`attemptConfig`/`endAttempt`/`sharedNote` through `pipeline.mjs`, `proc.mjs`, `agents.mjs`, `docs.mjs`.

## What I found
- **Wiring is sound.** The builder (`agents.mjs:213` via the sole `claude()` engine), gates (`pipeline.mjs:69`), check (`:80`), tree-gates (`:403`) and docs-writer (`docs.mjs:53,73`) all run with `portEnv(local)`. In the single-ticket `handle` path `work(local,…)` now carries the port + throwaway homes that path previously lacked — the exact ACH-24 gap. `settle` only does bookkeeping, so its unported `config` is harmless.
- **Subtraction is real.** `treeFor` no longer does inline port math; both paths now call one `attemptConfig`. `endAttempt`/`reapByCwd`/`attemptConfig` are each single-sourced and shared by both paths — no near-duplicates, nothing left dead.
- **No escape hatches, no comments.** Pure `.mjs`; grep of added lines found no `any`, no non-null/type assertions, no `ts-ignore`, no JS comments (matches were URLs and markdown).
- **Notes and report match the code** on every claim I checked.

## What I could not check
- The full two-real-process CLI reproduction of the ACH-24 shadow (start two actual servers, see B exit 1 with the holder line) — blocked by a headless permission prompt, not the sandbox. The mechanism is covered by `loopback-guard.test.mjs` with real sockets and real `EADDRINUSE`, and by the real-server spawn in `proc.test.mjs`.
- Done-check 4 on a *running* orchestrator: the live orchestrator is still on master, so my own verifier prompt shows the old role text. The branch's `sharedNote` is correct (verified in the diff); it flows through the single `claude()` path to both builder and verifier.
- The Linux `/proc` branch of `reapByCwd` and `lsof` exit-code-1 portability — reasoned, not run here; the author discloses this and leans on CI's `ubuntu-latest`. Reasonable.

CHECK done-check-1: PASS - `proc.test.mjs` starts a real `node mission-control/server.mjs` in the ticket env and it answers on its assigned port with an empty overview, never 4400 or the real home, and every ticket process goes through `portEnv`.
CHECK done-check-2: PASS - `proc.test.mjs` reaps a detached session-less child whose cwd is under the dir (SIGTERM then SIGKILL, one named log line) and leaves one outside it alone.
CHECK done-check-3: PASS - `loopback-guard.test.mjs` proves a wildcard start also claims 127.0.0.1 so a second loopback bind fails while the first still answers, and an already-held loopback rejects before the main server listens.
CHECK done-check-4: PASS - the branch's `sharedNote` now says use only the given ports, "Stop everything you start", and "never use port 4400", reaching builder and verifier through the one `claude()` path (diff-proven; not yet live on the master orchestrator).
CHECK done-check-5: PASS - the diff adds the protection section to both `orchestrator/README.md` and `mission-control/README.md` and the incident entry to `docs/05-unverified.md`.
CHECK typing: PASS - pure JS; no `any`, non-null/type assertion, or ts-ignore added.
CHECK comments: PASS - no JS/TS comment added (grep hits were URLs and markdown).
CHECK subtract: PASS - `treeFor`'s inline port arithmetic was removed and both paths now share one `attemptConfig`.
CHECK lean: PASS - `attemptConfig`/`endAttempt`/`reapByCwd` are single-sourced and shared, no near-duplicate and no newly-dead code.
CHECK notes: PASS - the design note and build report describe what the code actually does.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
