All checks complete. Repo clean, no strays, gates green, both new test files pass, orchestrator check green (42 flows), and my own real runs confirm the loopback guard on macOS. Here is the verdict.

The goal of ACH-25: nothing a ticket's build starts can shadow the live mission control on loopback or outlive the build, by three independent means. This round's actual change is the `listenGuarded` reorder (probe loopback → bind wildcard → claim loopback) to fix a Linux-CI `EADDRINUSE`; the rest carried over from the earlier attempt already on the branch.

Two principles shaped my review. **Prove It Works** — I did not trust the automated tests alone for done-check 3, since they exercise `claimLoopback` in the old order, not the new `listenGuarded`+`probeLoopback` CLI path; I drove the real `server.mjs` twice to observe that path end-to-end. **Subtract Before You Add** — I confirmed `treeFor`'s inline port math was removed and both paths now share one `attemptConfig`.

---

# Independent verdict — ACH-25

## What I ran
- `sh scripts/gates.sh` → **exit 0** (313 tests, `gates: ok`).
- `node --test orchestrator/test/proc.test.mjs mission-control/test/loopback-guard.test.mjs` → **7/7 pass**, witnessed.
- Read the orchestrator's own check at `.verify-evidence/orchestrator-check.txt` → `drive: 42 flow(s) passed`, exit 0 (I cannot run the browser check in-sandbox).
- **Real run A** (author's automated tests don't cover the new `listenGuarded` CLI path): pre-held `127.0.0.1:7161`, started MC on `0.0.0.0:7161` → exited 1 with `mission control: 127.0.0.1:7161 is already taken by node (pid 87914)`, **no ready line** — it does not half-start.
- **Real run B**: MC on `0.0.0.0:7162` answered 200 with `[]` on `127.0.0.1:7162` from its throwaway home (not 4400, not the real home), and a second `127.0.0.1:7162` bind got **EADDRINUSE**.
- Read the full diff, both READMEs, `docs/05-unverified.md`, design note and build report; traced `portEnv`/`attemptConfig`/`endAttempt`/`reapByCwd`/`sharedNote`/`dropTree`.
- Confirmed afterward: no listeners on 7160–7169, no stray `server.mjs`, `git status` clean.

## What I found
- **The round's fix is sound.** `listenGuarded` probes loopback (bind-then-close) before touching the real server, so a genuine prior holder is caught and the server never half-starts (run A). It then binds the real host and claims loopback explicitly; on macOS that explicit claim is what makes a second loopback bind fail (run B). On Linux the wildcard bind already covers loopback and the explicit claim's `EADDRINUSE` is tolerated — the right behavior, decided by what happened, not the platform name.
- **Subtraction is real.** `treeFor` no longer computes ports inline; both the single-ticket `handle` path and the worktree path now call one `attemptConfig`, and `endAttempt`/`reapByCwd` are single-sourced and shared. No near-duplicate; `holderOf` (port→listener) in `server.mjs` and `pidsUnder*` (dir→cwd) in `proc.mjs` are distinct queries in distinct modules, not duplication.
- **No escape hatches, no comments.** Pure `.mjs`; grep of added lines found no `any`, no non-null/type assertion, no `ts-ignore`/`ts-expect-error`, and no JS comments (every `//` hit was inside an `http://` URL).
- **Notes and report match the code** on every claim I checked, including the honest disclosure that the Linux branches are reasoned, not run here.

## What I could not check
- The **Linux** `/proc` reap branch and the Linux `listenGuarded` ordering — reasoned from the CI error and bind semantics, not run on a Linux host; the author discloses this and leans on `ubuntu-latest`. Reasonable.
- **Done-check 4 on a live orchestrator**: the live orchestrator runs master, so my own verifier prompt still carries the old role text. The branch's `sharedNote` (agents.mjs:84) is diff-correct and flows through the single `claude()` engine path (agents.mjs:206) to both builder and verifier.

CHECK done-check-1: PASS - `proc.test.mjs` and real run B show MC under a ticket env binds its assigned port (not 4400) with an empty overview from a throwaway home, and `portEnv` sets `ACHENTIC_MC_PORT`/`ACHENTIC_MC_HOST`/`ACHENTIC_HOME`/`CLAUDE_CONFIG_DIR` for every ticket process.
CHECK done-check-2: PASS - `proc.test.mjs` reaps a detached session-less child whose cwd is under the dir (SIGTERM then SIGKILL after grace, one named log line) and leaves one outside alone, and `dropTree` calls `endAttempt` before removing the worktree.
CHECK done-check-3: PASS - loopback-guard tests plus real runs A and B prove a wildcard start also holds 127.0.0.1 so a second loopback bind fails while the first answers, and an already-held loopback makes MC exit 1 naming the holder without half-starting.
CHECK done-check-4: PASS - the diff shows `sharedNote` now says use only the given ports, "Never use port 4400", and "Stop everything you start", reaching builder and verifier through the one `claude()` path (diff-proven; the live orchestrator still runs master so it is not yet live).
CHECK done-check-5: PASS - the diff adds the protection section to both `orchestrator/README.md` and `mission-control/README.md` and the incident entry to `docs/05-unverified.md`.
CHECK typing: PASS - pure JS; no `any`, non-null/type assertion, or ts-ignore/ts-expect-error in the added lines.
CHECK comments: PASS - no JS/TS comment added (every `//` grep hit was inside an http URL).
CHECK subtract: PASS - `treeFor`'s inline port arithmetic was removed and both paths now share one `attemptConfig`, with `endAttempt`/`reapByCwd` single-sourced.
CHECK lean: PASS - no near-duplicate (`holderOf` and `pidsUnder*` are distinct lsof/proc queries) and no newly-dead code.
CHECK notes: PASS - the design note and build report describe what the code actually does, including the honest Linux-not-run disclosure.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
