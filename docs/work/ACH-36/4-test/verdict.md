All checks complete. The change merges cleanly against current master despite being 8 commits behind. I started only the gates (completed) and synchronous test runs — no servers or lingering processes.

---

# Independent verifier verdict — ACH-36

## What I ran
- `git merge-base master agent/ACH-36` → branch is based on `c8107dd`; master has advanced **8 commits** since. So `git diff master..branch` wrongly shows master's forward progress as reverts. The real change is the single commit `8dc7929`, which I reviewed as `git diff c8107dd..agent/ACH-36` (28 files, +1362/−7).
- `sh scripts/gates.sh` → **371 tests, 0 failures, `gates: ok`** (no-comments clean).
- `node --test` on all eight new script test files directly → **32/32 pass**.
- Read `.verify-evidence/orchestrator-check.txt` (the orchestrator's out-of-sandbox run of `node tools/verify/drive.mjs all`) → **42 flows passed, exit 0**. I could not run `drive.mjs` myself (it needs headless Chrome, blocked in sandbox, as expected).
- Read every new script (`setup/bin/*.sh`), all four plists, every test file, the harness and `fake-node.mjs` in full.
- Adversarial / independent checks: grep for JS comments in the new `.mjs` files (none — the only `/*`/`*` hits are string-literal glob patterns in pre-existing files); `git merge-tree --write-tree master agent/ACH-36` → **clean, no conflicts** (the `template/CLAUDE.md` section this adds does not collide with ACH-32/ACH-35's already-merged edits); confirmed `setup/new-project.sh` copies `template/` from HEAD verbatim (`git archive HEAD template`), so the new section travels to new projects.

## What I found
- The scripts are faithful ports of the Mac-mini originals with the two portability fixes the design note claims: repo derived from `$0` (`cd "$(dirname "$0")/../.." `), and `node`/`open`/`nc` resolved through `PATH` rather than absolute machine paths. `run-tickets.sh` branches on `uname` for `TMPDIR`. The tests bind to real behavior, not smoke-passes: exact argv, exact cwd, an explicit env allowlist that asserts leaked keys (`RANDOMCALLER`) and `ACHENTIC_DISCORD_WEBHOOK_URL` are **absent**, the port-base formula and `MC_PORT = base+49`, the keeper's retry-once / usage-limit-6× / five-quick / time-limit / AFTER logic, two real git repos driven through a real fast-forward and rollback, and real `plutil -lint` on each rendered plist.
- `subtract`: the ticket is inherently additive — these six scripts never had a checked-in copy, so there was little to remove. The one subtraction (trimming `orchestrator/README.md`'s "Schedule it on the Mac mini" to a pointer at the new SETUP.md section) is present and named. `orchestrator/install-launchd.sh` is correctly retained (distinct generic per-app installer, still referenced as the README fallback) — not a near-duplicate of `install-services.sh`, which writes the four named Achentic services.
- Design note and build report match the code: the portability fixes, the `node`-shim-that-execs-real-node test trick, and the "nothing duplicated" claim all hold.

## What I could not check
- No real `launchctl`/`docker`/`open` against this machine's actual services — sandbox forbids it and the ticket says so; covered by stand-ins only.
- `drive.mjs all` I read from the orchestrator's evidence file rather than running it myself (Chrome blocked in sandbox). It passed. Note it exercises mission control's UI, which this change does not touch, so it confirms no regression rather than ACH-36 behavior.

## Notes (minor)
- `setup/bin/keep-running.txt.example` lists `uptime-kuma` / `glitchtip-web` — real product names rather than strictly "made-up" ones. Harmless (no real machine address/host/login, consistent with CLAUDE.md), and they match SETUP.md's named monitoring tools.
- The branch is 8 commits behind master; it merges cleanly (verified) but will need the base branch merged in before it lands.

---

CHECK done-check 1: PASS - `run-tickets.test.mjs` runs the launcher with a stand-in `node` and proves exact argv, cwd=repo, the full env allowlist with webhook/caller keys absent, sandbox/auto-merge/parallel/daily-cap/port-base/MC-port/MC-host, and exit 2 without a folder.
CHECK done-check 2: PASS - `keep-tickets-running.test.mjs` drives the keeper and proves it starts on ready/inbox, retries once (usage-limit six times), ends on nothing-left/time-limit/five-quick, writes `night-done`, and runs AFTER once unless `night-by-hand` exists.
CHECK done-check 3: PASS - `with-env`, `mission-control`, `keep-running`, `startup` tests prove env passthrough, port-wait-then-start-from-repo, container restart/alert/clear and Docker-down handling, and login opens; `keep-running.txt.example` ships.
CHECK done-check 4: PASS - `update-running-copy.test.mjs` drives two real git repos with stand-in `launchctl`/`nc`: exit 3 on active run or dirty tree, exit 0 when up to date, ff+restart+page-answers success, and rollback+restart+exit 1 when the page stays silent.
CHECK done-check 5: PASS - `install-services.test.mjs` writes all four plists with every placeholder substituted (real `plutil -lint`), prints the launchctl commands, is idempotent, leaves a differing plist alone without `--replace`, and keeps a dated copy with it.
CHECK done-check 6: PASS - `setup/SETUP.md` gained a "Keeping a project running" section (launcher, keeper with AFTER, four services, the settings table and where each lives, and what no repo holds) and `orchestrator/README.md` points at it; verified by reading the diff (documentation, no running-app surface).
CHECK done-check 7: PASS - `template/CLAUDE.md` gained "The owner's standing rules" (each rule once) and the Code "subtract before add" line, and `new-project.sh` copies `template/` from HEAD verbatim so a generated project holds it.
CHECK typing: PASS - the change adds no TypeScript; the new `.mjs` files add no `any`, non-null assertion, unsound `as`, or `ts-ignore`/`ts-expect-error`.
CHECK comments: PASS - the new `.mjs` test/harness files contain no JS comments (shell `#` comments do not count), confirmed by read and grep and by the green no-comments gate.
CHECK subtract: PASS - the ticket ships scripts never previously checked in, so little could be removed; the one subtraction, trimming README's scheduling section to a pointer, is present and named.
CHECK lean: PASS - no near-duplicate added; `install-launchd.sh` is retained for its distinct generic purpose and still referenced, and nothing is left dead.
CHECK notes: PASS - the design note and build report accurately describe the portability fixes, the node-shim test approach, and the "nothing duplicated" claim.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`, so no separate documentation-writer pass applies.

VERDICT: PASS+NOTES
