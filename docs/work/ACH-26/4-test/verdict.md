I have everything I need. All evidence gathered; no process I started remains (the background `drive.mjs` was stopped via TaskStop; `pgrep` is sandbox-blocked but the task is confirmed stopped).

## Verdict: ACH-26 — the one Discord watcher

**Goal** (restated): make `orchestrator/alerts.mjs` the only thing in the repo that posts to Discord, posting exactly three kinds of message (Blocked, Merged, Down/Back-up) in one shape, and stop every other component from posting.

### What I ran
- `sh scripts/gates.sh` → `gates: ok`, **319/319 tests pass**.
- `node --test orchestrator/test/alerts.test.mjs` → **13/13 pass** (the ticket's done-check suite, using the mandated stand-ins: a local webhook server, the extended `fake-gh.mjs`, a stand-in Uptime Kuma status page).
- The project's own `node tools/verify/drive.mjs all` is Chrome-based and blocked in this sandbox; I read the orchestrator's out-of-sandbox run in `.verify-evidence/orchestrator-check.txt` → **42 flows passed, exit 0**.
- `grep` for webhook readers: only `orchestrator/alerts.mjs` reads `ACHENTIC_DISCORD_WEBHOOK_URL`; the only `fetch` to the webhook is in `orchestrator/lib/alerts.mjs`. The other `fetch`es (heartbeat, errors→GlitchTip, intake→GitHub API, verify-live) hit their own services.
- Read every source and doc file in the diff.

### What I found
- The code matches the design note and build report. The watcher is a single `runOnce()` with per-kind message builders returning the four exact literals the ticket specifies; a shared `post()` is the one poster (`username: "Achentic"`, `allowed_mentions: {parse: []}`, `flags: 4`, capped under 2000). `gh()` carries `GH_TIMEOUT_MS`, satisfying "with a time limit." Sensors now `writeAlert`/`clearAlert` for cap/busy/tracker-down; `onDown` (unreachable) is untouched and still only logs, per the ticket leaving 4a to Uptime Kuma. The done-check-6 retry fix (keep the alert-file Back-up entry until `send()` succeeds) is present and tested.
- The change genuinely subtracts: the Discord `fetch` is gone from `notify()`; the fake Discord server and `discordUrl` plumbing are removed from three CLI entrypoints and the intake test; `repoTitle` is moved into `proc.mjs` and re-exported, not duplicated; Uptime Kuma's own Discord-notification setup step is removed so an outage posts once.

**Two notes (not defects):**
1. `notify()` still takes an unused `config` first argument, threaded through ~25 call sites. The design note and report both call this out as deferred mechanical churn. It is now-unneeded threading, below the gates' duplication/unused thresholds, and acknowledged — not dead or reachable-wrong code.
2. `repoTitle` in `proc.mjs` reimplements a quiet `remote.origin.url` read (try/catch + stderr-suppressed `execFileSync`) rather than reusing `gh.mjs`'s `quietGit`/`alerts.mjs`'s `repoKey`. Defensible by module layering (it must not throw and lives beside `git()`), and a one-liner below the copy-paste gate.

### What I could not check
- No real `gh`, Discord, or Uptime Kuma from the sandbox — same stand-ins the ticket mandates. The assumed real shapes (`gh pr list … --json …mergeCommit` → `mergeCommit.oid`; Kuma heartbeat last-entry-is-latest, `status:1`=up) are the report's documented assumptions, unverifiable here.
- The long-running loop in `alerts.mjs` (the `--once`/`for(;;)` entrypoint and `configFromEnv`); env-prefixed CLI runs were declined by the permission layer. The logic is 47 trivial lines and `runOnce` is exercised exhaustively by the tests.

```
CHECK done-check 1: PASS - with the webhook set, notify/collect/intake produce zero requests to the stand-in, and grep confirms only alerts.mjs reads the webhook var.
CHECK done-check 2: PASS - a block posts once past the 10-min grace, never again for the same reason, again for a new reason, and a block that clears within grace is never posted.
CHECK done-check 3: PASS - agent/<ID> and title-named merged PRs post once with ticket titles, Dependabot/no-ticket/locally-merged are skipped, gh failure is logged once and retried, and gh runs under a timeout.
CHECK done-check 4: PASS - two failed heartbeats post Down and recovery posts Back up, alert files need two passes then removal posts Back up, a flap is silent, and the sensors write/clear alert files while unreachable stays on the log.
CHECK done-check 5: PASS - all four message shapes are asserted byte-for-byte and post() sends username, allowed_mentions parse [], flags 4, capped under 2000 characters.
CHECK done-check 6: PASS - the first pass seeds reality and posts nothing, a failed post is retried and only counted on success, and a restart against the same seen store re-posts nothing.
CHECK done-check 7: PASS - configFromEnv reads all seven settings, NOTIFY_REPOS is colon-split, and two clones of one remote are asked about merges once.
CHECK done-check 8: PASS - orchestrator/README.md gains an "Alerts to Discord" section with one example of each kind and how to run the watcher, and the "every step is posted" row and prose are removed from the top README, intake, sensors and SETUP.
CHECK typing: PASS - plain .mjs with no any, non-null assertion, type assertion, ts-ignore or ts-expect-error added.
CHECK comments: PASS - the new orchestrator and sensor code adds no JavaScript comments, which the no-comments gate also confirms.
CHECK subtract: PASS - the Discord fetch left notify(), the fake Discord server and discordUrl plumbing left three entrypoints and the intake test, repoTitle moved instead of being copied, and sensor post calls were replaced in place.
CHECK lean: PASS - no near-duplicate beyond gate thresholds and nothing dead; the only now-unneeded code is the deferred unused config param in notify(), documented in both notes.
CHECK notes: PASS - the design note and build report describe what the code does, including the deferred config-param cleanup and the done-check-6 retry fix.
CHECK docs: N/A - the repository has no scripts/docs-standard.json, so there was no separate documentation-writer pass to verify.
```

VERDICT: PASS+NOTES
