# Open questions and test log

First what is still open, then a dated log of every test run. In the log, `sandbox/tiny-notes` is the local working copy with full branch history; it and the starter kit `template/` were removed on 2027-01-01, and are in the Git history before that day.

Rows keep their numbers, because the log refers to them. A row that is not here is closed.

| # | Open question | Where it stands | How to settle |
|---|---|---|---|
| 7 | How much of the weekly limit a ticket takes | Anthropic publishes no limits. Cost per run is recorded at list prices; the share of the limit is not measured | Compare `/usage` before and after a run |
| 8 | Subscription-funded headless runs | Permitted now; a change to meter them separately was paused "for now". `--bare` was slated to become the `-p` default | Keep the way of signing in easy to switch; check now and then |
| 10 | The separate agent user | Never set up. Unknown: whether headless sign-in and headless Chrome work for a user with no login session | Run the steps in [setup/agent-user](../setup/agent-user/README.md) |
| 11 | GitHub controls on a free private repository | Required checks and auto-merge are in use on this public repository. Their limits on a private one, and fine-grained token scopes, are not checked against GitHub's documentation | Read GitHub's documentation before relying on them |
| 12 | Backups and secrets | Not researched | Decide what of `~/.achentic/` and the apps' data needs a backup |

## Install test — 2026-11-21

Done, Claude Code 2.1.212:

- `claude plugin marketplace add cursor/plugins` → marketplace `cursor-plugins` added (user settings).
- `claude plugin install pstack@cursor-plugins --scope project` → v0.15.46, enabled. 58 `SKILL.md` files, 2 agents, Claude Code harness doc present. No `deslop` skill inside (row 3 confirmed).
- `claude plugin install mattpocock-skills@claude-plugins-official --scope project` → v1.3.1 (research saw 1.3.2 upstream), enabled. Row 6 install command confirmed.
- Both are **project scope**: active only in this folder (`.claude/settings.json`). Reinstall per app repo, or switch to `--scope user` to have them everywhere.

Not done — rows 2 and 10 still open:

- Headless run `claude -p "/pstack:poteto-mode …"` failed before any model call: `Failed to authenticate: OAuth session expired and could not be refreshed`. `claude auth status --text` reports the CLI login as expired.
- That expired CLI login belongs to a **work organization**, not a personal account. Before any headless run, log in with the personal Max account (`claude auth login`), or headless jobs will bill the wrong account.
- `--max-turns` and `--permission-prompts` do not appear in `claude --help` on 2.1.212. `--bare`, `--max-budget-usd`, `--permission-mode`, `--output-format`, `--model`, `--effort` do. Treat the first two as unconfirmed in the poller sketch.

## Headless test — 2026-11-21, after logging the CLI in with the personal Max account

Read-only routing test: `claude -p "/pstack:poteto-mode …route 'add a dark mode toggle'…" --model sonnet --output-format json`.

| Run | Result |
|---|---|
| Plain | Skill loaded and picked the Feature playbook, but two `Read` calls were denied: the harness doc and `playbooks/feature.md` sit in `~/.claude/plugins/cache/…`, outside the working directory. Steps could not be listed |
| With `--add-dir "$HOME/.claude/plugins/cache/cursor-plugins/pstack"` | Clean. Adapter doc, `feature.md`, architect skill and opening-a-pr playbook all loaded; all 8 Feature steps returned; no denials; 6 turns, 23 s |

What this settles and what it does not:

- Row 2, partly: `/pstack:poteto-mode` **does** resolve and route inside `claude -p` on a subscription login, provided the plugin cache folder is readable. A real build (subagent delegation, verification, commits) is still untested.
- Row 10, partly: headless auth works right after a fresh login. Long-run refresh under launchd is still untested.
- Overhead: the trivial run reported about 290k input tokens (mostly cache reads) and an API-equivalent cost of $0.40; the first run wrote ~98k tokens to cache in 3 turns. Globally installed plugins and hooks (superpowers, caveman, etc.) load into every headless run. A dedicated agent user with only pstack and Pocock installed should start much lighter — worth measuring before stage 3.

## Real build test — 2026-11-21, `sandbox/tiny-notes`

Throwaway repo: zero-dependency Node notes app, 3 tests, `scripts/gates.sh` (syntax, no-comments, size budget, tests). Ticket `tickets/001-dark-mode.md` written as a pstack contract. One headless run:

```bash
claude -p "/pstack:poteto-mode Implement the ticket in tickets/001-dark-mode.md. …" \
  --model sonnet --permission-mode acceptEdits \
  --allowedTools "Bash(node *)" "Bash(npm *)" "Bash(git *)" "Bash(curl *)" … \
  --add-dir "$HOME/.claude/plugins/cache/cursor-plugins/pstack" --output-format json
```

| Check | Result |
|---|---|
| Run | Exit 0, 15 turns, 50 s, API-equivalent $1.79 (1.17M cache-read tokens) |
| Output | One commit on `agent/001-dark-mode`, one file, +29/−1. No comments added, no new files, gate files untouched, nothing pushed |
| Gates, rerun by me | Green, 162/220 lines |
| Done-check, driven by me in a browser | Pass. No stored choice → follows OS (dark). Toggle → light, survives reload. Toggle → dark, survives reload |
| Agent's own verification | Weaker than the ticket asked: source inspection plus curl of the served page. It said so plainly under "Not verified" |
| Permission denials | 4: three compound "start server & curl & kill" commands and one `git commit` using a heredoc. Allow-patterns match simple commands only |

What this settles:

- Row 2: a real pstack Feature run works headless on the subscription, and the diff came out small and clean.
- The run's self-report was honest about what it had not checked.

What it shows is still missing:

- **No browser in the headless run**, so the agent could not run the done-check itself. This is exactly the gap pstack's `verify-<app>` skill is meant to close; build that before trusting unattended runs.
- **Allow-list friction.** Compound shell commands get denied. Either give the agent a `scripts/serve-check.sh` style helper it can call as one allowed command, or use auto mode inside a sandbox.
- No sign of subagent delegation or the cleanup passes in a 15-turn run; for a change this small pstack's ladder says most machinery is skipped. Not yet tested on a change big enough to trigger them.
- One minor product nit left in the diff: the theme is applied by a module script, so a stored dark choice can flash light for a frame on load.

## Front end and remaining playbooks — 2026-11-21, `sandbox/tiny-notes`

All headless (`claude -p`, Sonnet, `acceptEdits`, narrow Bash allow-list, `--add-dir` for the plugin cache).

### Pocock front end (worktree `sandbox/tiny-notes-front`, branch `front/tags`, uncommitted)

Six calls: `/setup-matt-pocock-skills`, then one session carried with `--resume <session_id>`: `/grill-with-docs <idea>` → answers → `/to-spec` → `/to-tickets` → approval.

| Step | Result |
|---|---|
| Setup | Wrote `CLAUDE.md`, `docs/agents/issue-tracker.md` (local markdown under `.scratch/`), `docs/agents/domain.md`. Preset answers in the prompt were enough |
| Grill | Explored the code, asked 8 questions with recommended answers, then waited |
| Answers | "Accept every recommendation" → `GLOSSARY.md` (3 terms) + one ADR |
| Spec | Asked a seam question first; the next command skipped it and the 52-line spec was published anyway |
| Tickets | Proposed 5 vertical slices with blockers, waited for approval, then published `.scratch/tags/issues/01`–`05`, all `ready-for-agent` |
| Cost | ~5 min wall time, API-equivalent $3.15, zero permission denials |

Settles: the Pocock chain works headless and resumable, and the local-markdown tracker works with no GitHub remote. Caveat: I stood in for the human and accepted every default; the interview is where a real owner adds value. It also needs at least three human turns (answers, seam, ticket approval), not one.

### pstack Bug fix (`agent/002-server-dies`, merged to sandbox `main`)

Bug was real: a malformed JSON POST killed the server process (reproduced by me before the run).

| Check | Result |
|---|---|
| Run | 2 commits in playbook order: failing repro, then an 8-line fix. No denials reported as blocking |
| Gates, rerun by me | Green, 4 tests |
| Done-check, on a running server by me | Pass: bad POST → 400, next GET → 200 |
| Independent probe | **A JSON body of `null` still crashes the server.** The agent reported "nothing outstanding" |

Lesson: the fix guarded one call site instead of the cause (an async handler with no error boundary). The author's own check passed; a non-author check found the sibling crash in one extra request. This is the strongest evidence so far for the non-author verdict gate.

### pstack Refactoring (`agent/003-routing-refactor`, **not merged**)

| Check | Result |
|---|---|
| Run | 31 turns, 174 s, API-equivalent $1.19, no denials. 2 commits in playbook order: pin tests first, then the restructure |
| Shape | If-chain → 4-row route table plus named handlers. `server.js` 60 lines before and after |
| Gates, rerun by me | Green, 6 tests, 169/220 lines |
| Behaviour, by me | 13-request probe against `main` and the branch: byte-identical output |
| Side effect | Agent removed blank lines between functions to stay inside the line budget, and said so |

Lesson: a raw line-count gate invites cosmetic squeezing. Count with a formatter applied, or budget by statements/exports instead.

### Scoreboard

| Piece | Status |
|---|---|
| Plugins install, load headless | Proven |
| Pocock setup → grill → spec → tickets | Proven headless, human answers simulated |
| pstack Feature, Bug fix, Refactoring playbooks | Each proven once on a 170-line app |
| Agents self-verifying in a browser | Not possible yet; needs `verify-<app>` |
| `/interrogate`, `/no-comments`, `/correct`, subagent delegation, cleanup passes | Not exercised |
| Poller, sandbox user, CI, preview, non-author verdict agent, deploy | Not built |
| Quota cost | Five runs today ≈ $8.5 API-equivalent; share of weekly Max limit not measured |

## Verification skill and non-author verdict — 2026-11-21, `sandbox/tiny-notes`

### `/pstack:create-verification-skill` (branch `agent/004-verify-skill`, merged to sandbox `main`)

| Attempt | Result |
|---|---|
| 1 | Stopped, wrote nothing: `Write` under `.claude/skills/` denied even with `--permission-mode acceptEdits` |
| 2, resumed with `--allowedTools "Write(.claude/skills/**)" "Edit(.claude/skills/**)"` | Still denied. Agent stopped and reported it both times instead of working around the guard |
| 3, resumed with a new layout | Done in 32 turns, 229 s. Helpers in `tools/verify/` (4 files, 503 lines, zero dependencies: raw DevTools protocol over Node 22's global `WebSocket`, headless Chrome). Skill text and 5-feature map staged in `tools/verify/skill/` |

Checked by me: `node tools/verify/drive.mjs all` → 3/3 features pass, 9 evidence files in `.verify-evidence/`, screenshot shows the real page with a note added, no Chrome left running. I read the skill text and copied it into `.claude/skills/verify-tiny-notes/`.

Rule for the runbook: **agents cannot write into `.claude/` headless.** Keep helper scripts in normal repo paths; a human installs or updates the skill text. That matches pstack's own rule that skill edits stay with the human. It also means pstack's daily `/maintain-verification-skill` cannot run fully unattended as designed — it can propose changes to a staging folder at most.

### Non-author verdict (fresh process, Opus; author was Sonnet) on `agent/003-routing-refactor`

| Check | Result |
|---|---|
| Run | 26 turns, 242 s, API-equivalent $2.19, 2 harmless denials |
| Used the skill | Yes: `drive.mjs all`, 3/3 pass on the branch |
| Break attempts | Ran branch and `main` servers side by side, 25 edge cases beyond the author's tests: 0 differences |
| Verdict | `PASS+NOTES`, written to `.verify-evidence/verdict-003.md` |
| Findings | Two server crashes, both proven by rerun and both shown to exist on `main` too: `POST /api/notes` with body `null` (the one I found by hand earlier), and `GET //` (new to me) |
| Obeyed limits | No tracked file edited, committed or reverted |

This is the strongest result of the day: the non-author gate independently found the crash the bug-fix author missed, found a second one nobody had, and correctly separated "pre-existing" from "introduced by this branch" so the refactor was not blocked for bugs it did not cause.

### New problems seen

- **Orphan processes.** Two `node server.js` processes were left running by agent runs (one from the skill build, one from the verdict agent's scratch copy of `main`). I identified them by working directory and start time before stopping them. Unattended runs need a wrapper that records and reaps child processes.
- Allow-list friction again: compound `echo …; cat … | wc -l` commands denied.

### Scoreboard update

| Piece | Status |
|---|---|
| Agents driving a real browser headless | Proven, zero dependencies |
| Non-author verdict gate | Proven once, and it earned its place |
| Open bugs in sandbox | `null` body crash, `GET //` crash, theme flash on load — good material for the next tickets |
| Still not exercised | `/interrogate`, `/no-comments`, `/correct`, subagent delegation, the 5 tags tickets |
| Still not built (as of 2026-11-21; the poller now exists, see the orchestrator entry) | Poller, sandbox user, CI runner, preview, deploy, process reaping |
| Today's total | Nine headless runs ≈ $13 API-equivalent; share of weekly Max limit still unmeasured |

## Full loop: verdict finding → ticket → fix → re-verdict — 2026-11-21

Ticket `tickets/005-single-request-crashes.md` was written from the two crashes the first verdict found, symptoms only, with a broad goal ("no single request can stop the server").

| Step | Result |
|---|---|
| pstack Bug fix (Sonnet) | 53 turns, 330 s, API-equivalent $2.11. Two commits in order: failing repros, then the fix. Fixed the cause this time: one try/catch around the whole request handler. Extended `tools/verify/drive.mjs` so the resilience feature covers both requests. Left no processes behind |
| My check | Gates green (173/220). On a running server: `GET //`, `POST null`, `POST [1]`, malformed JSON all → 400; next GET → 200 |
| Non-author re-verdict (Opus) | 27 turns, 311 s, API-equivalent $2.01. `PASS+NOTES`, written to `.verify-evidence/verdict-005.md`. Reproduced both crashes on a scratch copy of `main`, confirmed fixed on the branch, then sent 50+ further requests including raw malformed HTTP: none crashed or hung the server. No tracked file touched, no process left |

Notes worth keeping:

- The agent wrote the fix first, stashed it, then wrote the failing tests. The commit order satisfies the playbook; the working order did not. It reported this itself.
- The verifier judged `body ?? {}` (which the author called "belt, not required") worth keeping because it yields a more precise error message. A reasonable call, and it shows the keep/remove decision needs a judge, not a rule.
- One residual the verifier proved: if `index.html` is unreadable, `GET /` leaves that one client hanging (headers already sent). Not reachable by any request; `main` crashes outright in the same situation.
- Not flagged by either agent, noticed by me: unexpected server-side failures now answer 400 rather than 500.

What the day shows end to end: ticket → build → gates → verify skill → non-author verdict → new ticket from the verdict's findings → fix → re-verdict. Every stage ran headless on the subscription. Still simulated by me: the human merge decision, the queue/poller, and process cleanup on the first few runs.

Branch state: `agent/005-single-request-crashes` and `agent/003-routing-refactor` both carry a `PASS+NOTES` verdict and are unmerged. They conflict in `server.js`.

Day total: eleven headless runs ≈ $17 API-equivalent. Share of the weekly Max limit still unmeasured.

## First build on the TypeScript template — 2026-11-23, `examples/tiny-notes-ts`

Ticket: rebuild Tiny Notes in strict TypeScript on `template/`, behaviour identical to the JavaScript app, gate configuration off limits.

| Step | Result |
|---|---|
| First attempt | `Unknown command: /pstack:poteto-mode`, zero turns. A copied `.claude/settings.json` does not activate plugins in a new repo; `claude plugin install … --scope project` must be run inside it |
| Build (Sonnet) | 64 turns, 384 s, API-equivalent $2.83. One commit: `src/store.ts`, `src/server.ts`, `src/main.ts`, 6 tests. No gate or CI file touched, no process left |
| Gate failures on the way, as the agent reported | Import order and formatting (auto-fixed). Complexity gate rejected the request handler twice (32, then 21, limit 15); the agent split it into `serveIndex`, `createNote` and `route` and said the gate was right |
| My check | Six gates green. Verify drive 3/3. Sixteen responses identical to the JavaScript app, including `GET //` and a `null` body |
| Standards | No `any`, no comments, JSON body typed `unknown` and narrowed, every function typed. Three `as` assertions in `src/` |
| Non-author verdict (Opus) | 25 turns, 172 s, API-equivalent $1.81. `PASS`. 28 further requests against both apps, 0 differences. Judged each `as` and `unknown` sound, with a run behind each. Cleaned up one stray process left by its own comparison harness |

Settles: an agent builds to the TypeScript standards when the gates require them, and resolves a gate failure by changing code, not configuration. Does not settle: anything beyond a 100-line server.

New gap: nothing limits `as` assertions.

Running total: fourteen headless runs ≈ $21 API-equivalent. Share of the weekly Max limit still unmeasured.

## Orchestrator — 2026-11-23, `orchestrator/`

A Node script, no dependencies. One ticket per run: builder → branch checks → gates → browser verify → non-author verdict, up to three attempts, then `review` or `blocked`.

| Step | Result |
|---|---|
| Pipeline tests, fake agent, throwaway git repo | 7 of 7. Pass; gate failure resumed in the same session with the output; three FAIL verdicts then blocked; gate file touched; `package.json` scripts edited; dirty tree; verifier that edits; agent error; missing verdict line; daily cap; held and stale lock |
| Real ticket 002 (280-character limit with live counter), `sandbox/tiny-notes-ts`, one command, no hand steps | `review`, verdict `PASS`, first attempt. 7 min 20 s wall |
| Builder (Sonnet) | 5 min 18 s wall, API-equivalent $2.49. One commit: server check, page counter, 2 tests, a new `length-limit` flow in the verify drive |
| Verifier (Opus), no edit permission | 1 min 54 s, API-equivalent $1.31. Ran gates and drive, then five requests the author had not made (trailing spaces, emoji at the boundary, whitespace only). All correct |
| After the run | Repo back on `main`, clean. Ticket moved to `tickets/done/` and verdict saved on the branch. No process left |
| My check | Gates and the 4-flow drive rerun by hand on the branch: green |

Settles: the loop runs from a queued ticket to a mergeable branch without a human in between. Does not settle: the retry path with a real agent (only the fake one has failed so far), scheduled running, a second ticket in a row, quota share.

The builder's own `num_turns` and `duration_ms` (8 turns, 46 s) did not match the wall time; `runs.jsonl` now records wall time as well.

Running total: sixteen headless runs ≈ $25 API-equivalent.

## Orchestrator retry path with a real agent — 2026-11-23

Ticket 003 (health endpoint), same sandbox. The failure was forced: the orchestrator ran with an extra gate the builder was not told about (`CHANGELOG.md` must have a line for the ticket), so the builder's own gates passed and the orchestrator's did not.

| Step | Result |
|---|---|
| Attempt 1, builder (Sonnet) | 1 min 44 s, $1.03. Endpoint, test, drive check, one commit. Branch checks ok |
| Orchestrator gates | Failed on the changelog rule. Output sent to the same session with `--resume` |
| Attempt 2, same session | 1 min 14 s, $1.04. Added `CHANGELOG.md` with the entry, second commit. Checks, gates, browser verify ok |
| Verifier (Opus) | 1 min 7 s, $1.17. `PASS` |
| End state | `review` after 2 attempts, 4 min 15 s wall. Repo back on `main`, clean, no process left |

Settles: a resumed real session understands the orchestrator's finding and fixes it. Does not settle: a retry caused by a verifier FAIL on a real agent, or a failure the agent cannot fix (the three-attempt stop has only run against the fake agent).

Running total: nineteen headless runs ≈ $28 API-equivalent.

Merge of both branches, 2026-11-23, by hand: code merged without conflict. One conflict in ticket files: git read the `tickets/ready` → `tickets/done` move on one branch as a folder rename and tried to move the other, still-open ticket with it. Merged result: six gates green, 10 tests, drive 4 of 4. Exported to `examples/tiny-notes-ts`.

Fixed the same day: the orchestrator no longer moves ticket files. It commits only the verdict file on the branch, and a ticket counts as done when its verdict file is on the base branch. A new pipeline test reproduces the conflict on the old code and passes on the new (8 tests). Tickets 002 and 003 in the example sit in `tickets/done/` because they ran before this change.

First CI flake, 2026-11-23: on the push of that fix, the browser drive of `examples/tiny-notes` failed on GitHub although none of its files had changed and it had passed four runs before and six local reruns after. The job log was not readable without a GitHub login, so the cause is unconfirmed. One real race was found and removed: the drivers sent `Page.navigate` and only then started listening for the load event. Both examples now register the listener first.

Second CI flake, same day, other example: the browser drive of `examples/tiny-notes-ts` failed on a commit that did not touch it, after passing on the commit before and on eight local reruns. So the race fix above was not the whole cause, or not the cause. Still no log access. Two changes: the harness retries Chrome's start once and reports a spawn error instead of crashing, and the CI step now prints the failing flow's message as an annotation, which is readable without a login. The next flake will say why.

## Scheduled live check sensor — 2026-11-23, `sensors/`

The verify driver of the TypeScript example gained a `live` mode: it targets `VERIFY_BASE_URL`, starts no server, and runs only the two flows that leave nothing behind. The sensor runs that, and files a ticket after two failures in a row.

| Step | Result |
|---|---|
| Sensor tests, fake check, throwaway git repo | 7 of 7 |
| Live mode against a running copy of the app | Both flows pass; notes list empty afterwards; `all` refused against a live address |
| Sensor against a healthy copy | `ok`, nothing filed |
| Sensor against a copy whose delete was broken on purpose | Run 1 `suspect`; run 2 filed and committed `004-live-add-delete` with the failing output; run 3 `known`, nothing filed |
| Sensor against a stopped app | `down`, one alert, no ticket |

Not done: the filed ticket was not given to the orchestrator (the bug existed only in the broken copy, not in the repository). Not run on a schedule. Not run against an app behind Cloudflare. ntfy delivery not tested; no topic is configured.

## Uptime check — 2026-11-23, `sensors/uptime-kuma/`

Compose file for Uptime Kuma 2.5.12, bound to localhost, plus heartbeat pings from the orchestrator and the live check so that a job which stops running is noticed.

| Step | Result |
|---|---|
| Container from the compose file, on a MacBook (not the Mac mini) | Healthy in under 10 s, setup page on 127.0.0.1:3001, about 140 MB idle, reaches host services |
| Heartbeat test | Sends the result to the push address; a dead address does not fail the run |
| Cleanup | Container, volume and image removed from the MacBook |

Not done: admin account, monitors, ntfy notification and push monitors inside Uptime Kuma (they need an account only the owner should create). Outside pinger for the "whole house is down" case.

## Sandbox mode and agent user — 2026-11-23, `setup/agent-user/`

| Step | Result |
|---|---|
| Probe script run inside a sandboxed agent (Haiku, $0.14) | Writes outside the repository, `~/.ssh`, `~/.config/gh`, keychain query, example.com and github.com all blocked. Repository writes, npm registry and local ports allowed |
| Gates inside the sandbox | Failed at first (`mktemp` in the system temp folder); pass once that folder is writable |
| Headless Chrome inside the sandbox | Cannot start: needs a local socket. The only setting that allows it opens every local socket, Docker's included. Left blocked; the orchestrator runs the browser drive instead and saves the output for the agents |
| Real ticket 004 (note count, browser-only feature) with `ACHENTIC_SANDBOX=1` | `review`, `PASS`, first attempt, 3 min 30 s. Builder $1.11, verifier $1.69. Builder wrote the browser check without being able to run it; the orchestrator's drive passed 4 of 4 |
| Verifier inside the sandbox | Read the orchestrator's drive output, did its own HTTP checks. One command it tried was denied |
| Agent-user scripts | Syntax-checked, daemon file passes `plutil -lint`. Not run: they need `sudo` on the Mac mini |

Settles: the loop works with the agents confined. Costs: the verifier no longer drives a browser itself. Does not settle: anything about the separate user, Chrome without a login session, the token under launchd.

Running total: twenty-one ticket runs plus three probes ≈ $31 API-equivalent.

Branch `agent/004-note-count` merged by hand the same day, no conflict (the first merge since tickets stopped moving). Gates green, drive 4 of 4, exported to `examples/tiny-notes-ts`.

## Error collection — 2026-11-23, `sensors/glitchtip/`, `sensors/errors.mjs`

| Step | Result |
|---|---|
| GlitchTip 6.2 from the compose file (web + Postgres, no Valkey), on a MacBook | Health endpoint up within a minute, 127.0.0.1 only, about 250 MB idle for both containers |
| Its API description | Read from the running instance; the sensor's four requests match it |
| Sensor tests against a fake tracker | 5 of 5: nothing to do; new error to one ticket; oldest first, cap, minimum events; resolve after verdict and re-file on return; tracker down, repository busy |
| Ticket 005, error reporting in the example app, orchestrator in sandbox mode | `review`, `PASS`, first attempt. 79-line reporter with no dependency, 6 new tests against a local fake tracker, 16 tests in all. Also moved URL parsing so a malformed address is rejected on purpose instead of being reported as unexpected |
| Cost of that ticket | Builder $13.60 and 28 minutes, verifier $1.58. pstack ran its arena: three competing versions on Sonnet, Opus and Fable, then a judge. `--model sonnet` does not bind pstack's subagents, and `/pstack:setup-pstack` had never been run in the sandbox repo |
| A hung test | One of the builder's test runs hung for about 5 minutes in its scratch copy; the agent recovered by itself, 90 seconds before the orchestrator's 30-minute limit |
| Fix for the cost | Orchestrator now passes `--max-budget-usd` to every agent run (default $6 builder, $4 verifier; tested on the subscription: the run ends with `error_max_budget_usd`) and tells the builder to work as one agent. Not yet seen on a real ticket |

End to end against a real GlitchTip, same day, with the owner's go-ahead: throwaway container, a test user with no password, one project, one token, all deleted afterwards.

| Step | Result |
|---|---|
| Example app with a store that throws, `ERROR_DSN` set | Two unexpected errors sent; GlitchTip accepted them and grouped them as one issue with count 2. A malformed-JSON request was not reported |
| Sensor run 1 | One ticket, committed, with error type, message and five stack frames |
| Sensor run 2 | `ok`, nothing filed |
| Verdict file added, run 3 | Issue marked resolved in GlitchTip |
| Error sent again, run 4 | GlitchTip reopened the issue; second ticket filed, saying it had come back |

Found and fixed: the ticket said "Where: not recorded" because GlitchTip's issue has no culprit for these events; the sensor now takes method and path from the event.

Not done: GlitchTip's web sign-up and token screens, scheduling, feeding such a ticket to the orchestrator.

Running total: about twenty-six runs ≈ $47 API-equivalent.

Changed later the same day at the owner's request: pstack runs at its defaults. The one-agent instruction was removed, the per-run guard raised to $25 (builder) and $8 (verifier), the builder timeout to 60 minutes. Reason given: a Max plan, no need for a small budget. Not yet run on a ticket with these settings.

## Machine setup scripts — 2026-11-23, `setup/`

| Step | Result |
|---|---|
| `setup/doctor.sh` on a MacBook | Ran; correctly reported one thing missing (no global git identity) and everything else ok |
| `setup/new-project.sh` into a scratch folder | Project created from the committed template, both plugins enabled for it, `npm ci`, gates green, first commit, clean tree |
| `setup/status.sh` against the sandbox state | Jobs (none installed), per-app queue with merged tickets shown as merged, runs and cost for today and seven days, last log lines, containers |
| `run-as-agent.sh` pulling before a run | With a local bare remote: new ticket pulled, a locally committed sensor ticket kept on top |
| `CLAUDE.md` + `setup/SETUP.md` | Written. Not yet tried by a fresh Claude session on another Mac |

Not done: any of it on the Mac mini; the `errors` job through `install-daemon.sh`; a fresh session actually following the playbook.

## Issue intake and Discord progress — 2026-11-23, `intake/`, `orchestrator/lib/notify.mjs`

Requested by the owner in place of phone alerts: create work from anywhere, see which step each feature is at.

| Step | Result |
|---|---|
| Intake tests against a fake GitHub and fake Discord | 3 of 3: owner's labelled issue to one ticket and one post; a stranger's issue ignored and reported once, pull requests skipped; token sent when given, GitHub down, repository busy |
| Notifier test | Message format, mentions switched off, long bodies trimmed, a failing webhook never fails the run |
| Orchestrator test for the announced sequence | Ten posts in order for a ticket that fails the gates once and then passes |
| Intake against the real GitHub API, read-only, public repository | Answered; no labelled issues, nothing filed |

ntfy is gone; `ACHENTIC_NTFY_URL` is replaced by `ACHENTIC_DISCORD_WEBHOOK_URL`.

Not done: a real issue through the intake, a real Discord channel, the issue form rendered on GitHub. Nothing writes back to the issue.

## Mission control — 2026-11-26, `mission-control/`

A zero-dependency web page over the files the orchestrator and Claude Code already write. Requested by the owner: one place for all projects, with each ticket's whole workflow and which agents and skills did what.

| Step | Result |
|---|---|
| Tests on a made-up project and run record | 5 of 5: stations and tallies; timeline, skills, tools, helper agents, verdict; new ticket into the inbox without touching the repository; cross-site, wrong content type and odd paths refused; access word |
| Orchestrator test | An idea in the inbox becomes a numbered, committed ticket and is built |
| Against the sandbox's real history | Five tickets listed at the right stations. Ticket 005 showed `pstack:poteto-mode`, the feature playbook, the arena skill, four helper agents (Fable, Opus, Sonnet, an Opus judge) with tool counts, and the verdict |
| In a browser | Desktop and phone width looked at; New ticket form opens; no console errors |

Found while looking: nested lists rendered as `[object …]` in the ticket panel; fixed.

Not done: the "Working now" panel during a real run. No agent was started: the Claude CLI on this MacBook was logged into a work account on that day. Also not done: behind Cloudflare Access, the keep-running daemon, the retry button on a real blocked ticket.

## Phases and short ticket ids — 2026-11-26

Asked for by the owner: see the work in phases (plan, design, build, test, deploy, maintain) with each phase's files, and ticket names that read clearly.

| Change | Check |
|---|---|
| Ids are the project's initials and a number (`TN-6`); the title is shown beside the id everywhere | Orchestrator, sensor and intake tests updated; old `004-note-count` style still accepted |
| The builder must write `2-design/design.md` and `3-build/report.md`; the branch check sends it back without them | New test: a builder that skips them is sent back and passes on the second try |
| On a pass the orchestrator saves ticket, gate output, browser output and verdict under `docs/work/<ID>/` | Test reads the five files from the branch |
| Mission control: six-phase line per ticket, ticket page split by phase with its files and the pstack skills loaded | Tests updated (35 in all). Looked at with a demo project built by the fake agent: one merged, one blocked in Test, one blocked in Build |

Not done: a real agent has not yet been asked to write the two notes. The prompt for it is untested on a real run; the Claude CLI on the test machine was still on a work login. `docs/08-phases.md` assigns pstack's skills to phases by reading their descriptions; pstack itself does not define phases.

## CI browser-drive failure, cause found — 2026-11-26

The CI run for the phases commit failed in the plain-JavaScript example's browser drive. The annotation added earlier gave the reason for the first time: `[add-delete] FAILED: Error: ENOTEMPTY: directory not empty, rmdir '/tmp/tiny-notes-verify-…/Default'`. The flow itself had passed; removing Chrome's temporary profile failed because Chrome's helper processes were still writing to it. Six tries over one second were not enough on the CI machine.

| Change | Check |
|---|---|
| Both examples' `tools/verify/lib/harness.mjs`: removal retried ten times with growing waits; if it still fails, a warning is printed and the flow's result stands | Both drives and both gate scripts exit 0 locally; 35 tests pass |

Not proven: that this was also the cause of the two earlier CI failures (their logs were not readable), and that the failure is gone on CI; it did not reproduce locally before or after. A leftover profile directory in the temp folder is now possible and is not cleaned up later.

## Deck rewritten around the six phases — 2026-11-26

`tools/decks/agentic-dev-cycle.js` now builds a 17-slide deck: the whole cycle, where the orchestrator sits (one run covers Design to Test), one slide per phase with who, what it saves, the skills used and the orchestrator's part, a skills map, the ticket trail, gates, safety, tokens, running it, proven and not. `Agentic dev cycle.pdf` sits beside the `.pptx`.

| Run | Result |
|---|---|
| The pptx skill's `validate.py` on the `.pptx` | All validations passed |
| Keynote export to PDF and slide images; every slide looked at | No overflow left after two rounds of fixes |

Not checked: how it looks in PowerPoint itself; LibreOffice is not installed, so the PDF comes from Keynote. Triage and the architecture report are shown as typed by you, following `08-phases.md`; `06-which-tool-when.md` still says the orchestrator starts them, and no code does.

Also untested: the GitHub-issues poller sketch and gate script in 03-setup-runbook.md. The CLI flags in them (`--permission-mode auto`, `--permission-prompts none`, `--max-turns`, `--bare`, `--max-budget-usd`) come from the docs as reported by researchers; confirm against `claude --help` on your install.

The reconciliation of pstack with Pocock's skills is this project's own judgment. Neither author mentions the other.

## Mission control Monitoring tab — 2026-12-14

A Monitoring tab beside Tickets, per project: up or down and since when, uptime over 24 hours, 7 and 30 days, the last 100 checks, every bug and error with count and last seen, and the tickets each became with their phase. Settings in `~/.achentic/<app>/monitoring.json`. Uptime Kuma's compose now listens on 3011, since the Mac mini's apps use 3001.

| Run | Result |
|---|---|
| `node --test` over all four test folders | 39 pass, including 4 new in `mission-control/test/monitoring.test.mjs` |
| The tab, driven in headless Chromium against the test's fake Uptime Kuma and GlitchTip, desktop and phone width | All four states render (working, nothing set up, trackers not answering, settings file not JSON); a linked ticket opens its ticket page; no console errors |
| Uptime Kuma's status-page, heartbeat and badge routes, and GlitchTip's issue fields | Read from their source (Uptime Kuma tag 2.5.12, GlitchTip backend master). Not called on a running instance |

Not proven: anything against a real Uptime Kuma or GlitchTip, since neither runs anywhere yet. Whether GlitchTip's project issue list without a query includes resolved issues (the tab falls back to the sensor's own record for those). Uptime Kuma's heartbeat times are read as UTC. The "Open in GlitchTip" link uses the address in `monitoring.json`, so from another machine on the tailnet it only works if that address is reachable there. The new compose port was not started.

## Deciding from mission control — 2026-12-14

Tickets that are ready to merge or blocked now get a box at the top of their page: the verdict and notes, a live preview of the branch, a note, and Approve and merge / Send back / Reject. Mission control writes the choice to `~/.achentic/<app>/decisions/`; the orchestrator applies it with `decide` when idle or at the start of its next run. Merges are local, run the gates and browser drive on the base, and are undone if those fail. `ACHENTIC_AUTO_MERGE=1` merges plain PASS verdicts without asking.

| Run | Result |
|---|---|
| `node --test` over all four test folders | 47 pass. New: 9 in `orchestrator/test/decisions.test.mjs` (merge, merge of a blocked ticket, gates failing after merge, conflict, send back with note, reject, dirty tree, auto-merge, `decide` using the last run's base branch), 3 in `mission-control/test/review.test.mjs` (preview from a worktree, refused decisions, a decision merged by a real `decide` process) |
| The `decide` test with the base-branch fallback removed | Fails, as it should |
| The ticket page in headless Chromium against a demo project | Ready-to-merge and blocked boxes render, the preview starts and its link appears, no console errors |

Not proven: anything on the Mac mini; no real app's preview command has been run through it, and the learn-japanese app still needs a `scripts/preview.sh` that copies its data. A merge runs the browser drive, which needs Chrome on the machine. While the merge's checks run, the ticket can show as merged for a few seconds before it is undone if they fail. The preview's process keeps running if mission control restarts, until the next preview replaces it.

## Several tickets at once — 2026-12-16

`ACHENTIC_PARALLEL` lets one orchestrator run build several ready tickets at the same time, each in its own git worktree under `~/.achentic/<app>/worktrees/` with its own block of ten ports. With auto-merge on, passing tickets are landed one at a time: the base is merged into the branch, the gates and browser drive are rerun, and a conflict or a failed recheck goes back to the same builder session. A ticket line `Depends on: <ids>` keeps it queued until those tickets are merged. Mission control shows every ticket in progress and what a queued ticket waits for. Left unset, the orchestrator runs one ticket at a time as before.

| Run | Result |
|---|---|
| `node --test` over all four test folders | 59 pass. New: 7 in `orchestrator/test/parallel.test.mjs` (two builders proven to overlap, separate checkouts and ports, sandbox write access to the shared `.git`; catch-up and merge; conflict sent back and resolved; clean merge that breaks the gates sent back; `Depends on`; daily cap and one blocked beside one merged; failed checkout setup), 1 in `mission-control/test/parallel.test.mjs` |
| The two new test files with `orchestrator/lib`, `sensors/lib` and `mission-control/lib` put back to master | Both fail, as they should |
| Mission control's front page in headless Chromium with two worktrees present | Two "in progress" boxes, "one of 2 at once", "Waiting for NOT-1 to merge", no console errors |

Not proven: any real Claude run. The agents were the fake one, so these are open: whether the project-scope plugins load when `claude` starts in a worktree outside the app folder; whether the sandbox lets git commit from a worktree (the shared `.git` folder is added to its write list, untested on macOS); whether agents keep to their ports, which is only an instruction plus the `PORT` variable; how `npm ci` per checkout behaves for a real app (time, disk, native modules such as better-sqlite3); rate limits with several runs on one account. A ticket brought up to date by a clean merge is not seen again by the verifier. A run killed part-way leaves its worktrees and branches; the next run reports "Branch already exists" for those tickets and `retry` clears them. The preview in mission control is still one per project.

## Agents on other machines — 2026-12-16

Mission control has a Machines tab. `mission-control/reporter.mjs`, run on another computer, reads Claude Code's session records there and posts a summary every five seconds to `POST /api/machines/<name>`; `GET /api/machines` and the tab show each computer, its sessions, what each is doing and its helper agents, with a count of those at work.

| Run | Result |
|---|---|
| `node --test` over all four test folders | 66 pass, 7 new in `mission-control/test/machines.test.mjs`: working or idle from a record, the snapshot of a made-up Claude folder with Windows paths and helper agents, a real report over HTTP into a real mission control, the access word, refused requests, going offline and being forgotten, and cutting oversized or malformed reports to size |
| The tab in headless Chromium, desktop and phone width, fed by the reporter from a made-up Claude folder | Empty state with the command to run, then the machine with one working session, its helper agent and one idle session; the tab reads "Machines (2 working)"; no console errors |

Not proven: anything on Windows or against real session records. The made-up records follow the layout the transcript reader already relies on from the Mac mini (`<session>.jsonl`, `<session>/subagents/agent-*.jsonl` with `.meta.json`); a different Claude Code version may lay them out differently, and sessions started from the Claude desktop app are assumed, not checked, to be written to the same folder. Whether "working" matches what is really happening has only been reasoned about, not watched. The reporter was not left running for hours.

## Auto-merge — 2026-12-16

`.github/workflows/auto-merge.yml` turns on GitHub's auto-merge (squash) for each pull request the repository owner opens from a branch of this repository. It refuses to do so while `master` has no required status checks, because without them GitHub would merge before CI finishes.

Not proven: the workflow has never run; it starts working for pull requests opened after it reaches `master`. It needs "Allow auto-merge" switched on and a ruleset on `master` requiring the five CI checks, both of which only the owner can set. A merge made this way does not start the CI run on `master` that a merge by hand does.

## Mission control as Six Galleries, on real data — 2026-12-18

The mission control page was replaced by the approved "Six Galleries v3" layout and wired to the server: headcount by role on top, a Needs you rail, six chambers by phase, merged tickets as gold bars, one status line with a Details drawer (Money, Monitoring, Machines, Activity), a ticket panel, All tickets, Wall mode. The design's simulation is gone. New on the server: role inference per ticket (`lib/crew.mjs`, brought over from the pixel-art branch without its art), `lib/workforce.mjs` and `GET /api/workforce` with an in-memory history, and `test/support/demo-home.mjs`, which builds a made-up home for looking at the page.

| Run | Result |
|---|---|
| `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` | 82 pass. New: 6 in `mission-control/test/workforce.test.mjs` (count by role in fixed order, by-hand sessions kept out of the roles, sensor kinds, history interval and size, the endpoint over HTTP against the demo home, the access word and an empty home), 8 in `crew.test.mjs`, 2 in `mission-control.test.mjs` (crew on the ticket list; the page is one file that loads nothing from elsewhere and holds no demo tickets). `machines.test.mjs` asserted on the old Machines tab's id; it now asserts on the Machines column and the endpoint the page reads |
| The page in headless Chromium against the demo home (two projects, four tickets in progress, one ready to merge, one blocked, queued, an inbox idea, merged, done, rejected, made-up Uptime Kuma and GlitchTip, one machine reporting) at 1440x900 and 1100x800 | Total 11 working with one or two per role; Needs you 3 (error without a ticket, blocked, ready to merge, oldest first); cards in the chamber of their phase; role hover with sparkline and a pinned role dimming other tickets; "More" on a rail card; ticket panel for a ready, a blocked and a running ticket; a typed note and the panel's scroll position kept across a refresh; Merge on the rail wrote `decisions/LJA-2.json` and the card changed to "Merge requested…"; New ticket wrote an inbox file and the card appeared in Plan with its `<b>` shown as text; Details drawer; All tickets (18 rows); legend; project filter; Wall mode; a cart ride and merge burst when a phase was changed under the page. Screenshots were looked at |
| Sign-in with an access word set | Form shown on 401, wrong word refused with the server's message, right word loads the page |
| An empty home | "No project has run yet" with how to start, zeros on top, New ticket says a project is needed |
| Console | No page errors. Expected resource errors only: the 401s before sign-in, and one 400 from asking for a preview in a project with none set up, which the page shows as a message |

Not proven: anything against the Mac mini's real projects, real Claude session records or a real run in progress; the roles shown are inferred from made-up transcripts. Real Uptime Kuma and GlitchTip. A real GPU, Safari, Firefox, a real phone (one 390 px screenshot was looked at; that layout is basic). Reduced-motion mode was written, not looked at. The preview button was not driven to a running preview in the browser, and Send back and Reject were not clicked in the browser; the server side of all three is covered by `review.test.mjs`. A chamber with more tickets than fit scrolls, seen with five cards at 1100x800 only. Many projects at once: the status line cuts off rather than wraps. Ticket ids much longer than `LJA-14` are cut with an ellipsis. `/api/workforce` reads every project's tickets again on each request, so with the five-second refresh the server does that work twice; not measured on a large project. CI lists test files by name and does not yet run `workforce.test.mjs`, `crew.test.mjs` or `parallel.test.mjs`.

Approximations on the page: the Done chamber's header figure and each group's cost are the all-time cost of every run of that project, any ticket, any role, at list prices as Claude reports them — not a bill, and not scoped to only the merged or shown tickets. Running time on a card counts from the ticket's last "started" log line. There is no daily run cap on the status line, because the cap lives only in the orchestrator's environment. The headcount is for all projects even when the filter shows one. The design's "File ticket" button on an error became "Open monitoring", since the error sensor files those tickets itself.

## A crew on one ticket — 2026-12-18

A ticket line `Crew: N` (2 to 5) makes the orchestrator add an instruction to the builder's first prompt: start exactly N helper agents at once, each returning a competing design from a named take (Minimalist, Sceptic, User advocate, Architect, Wildcard) without editing files, then pick one, record the comparison in the design note and build it. Tickets without the line get the prompt they got before.

| Run | Result |
|---|---|
| `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` | 83 pass. New: 1 in `orchestrator/test/orchestrator.test.mjs` (the builder of a `Crew: 3` ticket is told to start three helpers with the first three takes and the verifier is not; a build sent back after a gate failure is not asked again; 40 is cut to 5; `Crew: 1`, `Crew: 0`, a word instead of a number and the word crew inside a sentence add nothing). It fails with the change to `orchestrator/lib` and `sensors/lib` taken out |

Not proven: no real Claude run was made with a crew. Whether pstack's builder obeys the instruction every time, whether the helpers really stay read-only, whether their descriptions come out as the takes so mission control names them that way, and what a crewed build costs are all unmeasured; the "three to five times" figure comes from one earlier run where the builder started helpers on its own (about $15 against about $3). The spending cap and the build time limit are not raised for a crew, so a large crew may hit them. The unfilled template line `Crew: <2 to 5 ...>` is read as no crew, by reasoning about the pattern, not by a test.

## The arena, decision records and subtract first — 2026-12-18

Replaces the crew above: the `crewNote` in the builder's prompt is gone and `Crew: N` now means `Arena: N`. A ticket line `Arena: <lenses | N | auto>` makes the orchestrator run, before the builder, an optional routing call, a research round and a critique round (one read-only run per lens, in parallel) and a judge, save everything under `docs/work/<ticket>/2-design/arena/`, write a decision record to `docs/adr/<ticket>.md` and hand the builder the decision. Lenses, rubric and shared lessons are files under `orchestrator/arena/`; an app overrides them under `tickets/arena/`. Every builder is now told to subtract before adding and every verifier to check it. Mission control names researchers and the judge on the ticket and shows the decision, record and proposals in the Design phase.

| Run | Result |
|---|---|
| `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` | 97 pass. New: 13 in `orchestrator/test/arena.test.mjs` (order and flags of every arena call, parallel research, lens picking, app lenses and rubric, missing researchers, failed critique, failed judge, a writing agent blocks, unknown engine, no second arena on a send-back, record index and lessons, routing), 1 in `mission-control/test/crew.test.mjs`, 1 in `mission-control/test/arena.test.mjs`. Removed: the crew test. The spending-cap test now also asserts the subtract-first wording in the builder's and verifier's prompts |
| The page's script parsed with `new Function` | No syntax error |

Not proven: no real Claude run was made, so nothing here shows that researchers stay inside their lens, that a resumed session works for the critique when several sessions share one checkout, that `WebSearch` and `WebFetch` are usable in a headless run with these flags or under the sandbox, that the judge writes a usable `## ADR` section with `Tags:` and `Related:` lines, that the routing call routes sensibly, or that "subtract first" changes what a builder does. Cost and time are estimates. The read-only rule rests on the tool list and on the check that the checkout is unchanged after each round; a researcher that wrote outside the repository would not be caught without the sandbox. The mission control page was not opened in a browser with an arena ticket; only the data behind it is tested. Not on the Mac mini.

Later options the owner liked, not built: feed the cause of a failed build back to the researchers and into the lessons; a per-ticket cost ceiling that warns before it is passed; a plain-language summary at the end of each ticket.

## Gates tightened with pstack's TypeScript rules — 2026-12-18

`template/biome.json` now errors on `as` (except `as const`), unawaited promises, nested ternaries and `@ts-ignore`. `template/scripts/no-comments.sh` parses every TypeScript and JavaScript file and allows no comment at all. `template/scripts/gates.sh` has a step that fails on `JSON.parse(` or `.json()` unless the line declares `: unknown =`. The same files went into learn-japanese-anki with the code they flagged rewritten.

| Run | Result |
|---|---|
| `npm run gates` in `template/` | ok |
| A seeded `src/zz.ts` in `template/` with a comment inside a type, a floating `fetch`, an untyped `JSON.parse`, a nested ternary and an `as` | Biome reported `noFloatingPromises`, `noNestedTernary` and `noUnsafeTypeAssertion`; the comment gate named the comment; the grep named the `JSON.parse` line; `gates.sh` exited non-zero |
| In learn-japanese-anki: a seeded file with comments inside an interface, a type alias, JSX, a doc comment, a link comment, `@ts-expect-error`, `biome-ignore`, a trailing comment and one at end of file, beside `//` inside a string, a regex, a JSX attribute and JSX text | All nine comments reported, none of the four look-alikes |
| `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` | 97 pass. No orchestrator or sensor code changed |

Not proven: no ticket has been built by a real agent under these gates, so whether a builder gets stuck when it cannot suppress a lint rule is unknown. `useExhaustiveSwitchCases` was tried and did not fire on a switch with a missing case, so it was left out; exhaustive switches rest on the `never` default arm and the compiler. Both nursery rules may change behaviour in a later Biome. `examples/tiny-notes-ts` was not moved to the new gates. Type-checking `tools/verify/*.mjs` was tried in learn-japanese-anki and produced 205 errors, so it was left out.

## Review checklist on pull requests — 2026-12-18

The verifier's report was free text ending in one VERDICT line. It now also has to end with one `CHECK` line per entry of `orchestrator/review/checklist.json`. `orchestrator/lib/checklist.mjs` builds the same list for every ticket from the saved gate output, browser output, verdict, decision record and run records; `orchestrator.mjs review` (and every `run` with `ACHENTIC_PR_REVIEW=1`) posts it as one comment per ticket on the base branch's open pull request through `gh api`; mission control shows it at the top of a ticket's Test section.

| Run | Result |
|---|---|
| `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` | 103 pass. New: 6 in `orchestrator/test/review.test.mjs` (rows per gate, flow and verifier line in the file's order; a red gate run and a ticket from before the checklist; arena rows and the comment's markdown; the verifier's prompt carries every ask; posting, leaving unchanged and editing comments through a fake `gh` against a real pushed repository; no pull request, and a failing `gh`). `mission-control.test.mjs` asserts the checklist on a ticket |
| The checklist built from learn-japanese-anki's real saved files for LJA-3 (gates.txt, browser.txt, verdict.md on `claude/project-thread-81r7wo`) | Six gates and four flows read correctly as pass; the six verifier rows read "not reported", as expected for a verdict written before this change |
| `gh api` with `{owner}/{repo}` in a query string, and the paginated comment listing with `--jq`, against this repository | Both answered as the code expects |
| The ticket drawer in headless Chromium against the demo home | The table fits the drawer, reasons under each check; no page errors. Screenshot looked at |

Not proven: a real verifier has never been asked for the CHECK lines, so whether it gives all of them, in that exact form, is unknown; a missing line shows as "not reported" and does not stop the ticket. A FAIL line next to a PASS verdict is shown as it is and not acted on. Posting has not been run by the orchestrator against a real pull request; creating and editing a comment with `-F body=@file` was tried once by hand on this change's own pull request. A pull request from a fork, a remote not named `origin`, and more than one open pull request for the branch (the first is used) were not tried. The gate rows trust the `gate:` lines the gate script prints; a gate script that prints none gets one row for the whole command. Not deployed to the Mac mini.

## Mission control: a ticket in Test showed only a developer — 2026-12-18

Read from the Mac mini's own `orchestrator.log` (read-only) at the moment it was seen: LJA-7 had passed its verdict and was waiting for LJA-8, built alongside it, before landing; LJA-8 had failed the browser drive and was back with the builder on attempt 3. Mission control kept both in the Test column, because any earlier test line put a ticket there, and showed a builder at work on LJA-7, because "verdict PASS" was not a step it knew and it fell back to "the builder is working". A running ticket's column now comes from the step that is running: with the builder when it was sent back, Test only while the gates, the browser drive or the verifier run, Deploy with no one working once it has passed and is waiting to land.

| Run | Result |
|---|---|
| `node --test` over all four test folders | 104 pass. New in `mission-control/test/parallel.test.mjs`: the same three log sequences (passed and waiting, sent back, verifier running) give Deploy with no one working, the builder's column with a builder, Test with the verifier as Review; it fails without the change |

Not proven: not looked at on the Mac mini's running mission control, which has not been updated. The gates and the browser drive last about ten seconds each, so the Auto check worker is rarely on screen; that is what really happens, and nothing was changed there.

## Unattended runs: notes auto-merge, `run --all`, `retry --keep`, pause at the usage limit (2026-12-19)

Why: on 2026-12-18 a four-ticket run on the Mac mini stood still for fourteen hours. A ticket had stopped at the account's usage limit, the session driving the run fixed its branch by hand, and the hand merge waited on an approval nobody was awake to give.

What was run: `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs`, all passing, with twelve new tests in `orchestrator/test/unattended.test.mjs` against the fake agent: PASS+NOTES merged under `ACHENTIC_AUTO_MERGE=notes`; a FAIL never merged; `run --all` taking a ticket and then its dependant, stopping at the first that does not merge, waiting out a pause and giving up after the allowed number; a limit message pausing the ticket with no attempt used, in one checkout and in a parallel worktree; `retry --keep` resuming the saved builder session on the same branch with the finding and the note.

Not proved: none of it has run with real Claude. The limit is recognised by the words "session limit", "usage limit", "weekly limit" or "rate limit" in the builder's error, taken from one real message ("You've hit your session limit · resets 1am"); other wordings would still block the ticket. The wait is a fixed number of minutes, not the reset time in the message. A verifier that hits the limit still blocks the ticket. Mission control shows a paused ticket as queued, with no word that it is paused.

## Achentic as a project of its own orchestrator (2026-12-19)

Why: Achentic's changes came in as pull requests written outside the cycle, so mission control never showed them. The repository now has what the orchestrator asks of any app: `tickets/`, `scripts/gates.sh` (no comments under the four code folders, then every test), and the ticket rules in `CLAUDE.md`. The orchestrator refuses any action whose `--repo` is the checkout it runs from, so the tickets are built in a second clone.

What was run: `sh scripts/gates.sh`, 117 pass. New in `orchestrator/test/orchestrator.test.mjs`: `run`, `status` and `decide` against the orchestrator's own checkout exit with the refusal and create nothing under `ACHENTIC_HOME`; it fails without the change. CI's "Orchestrator pipeline tests" job now runs `sh scripts/gates.sh`, which adds the test files its list had left out.

Not proved: no Achentic ticket has been built, with the fake agent or with real Claude. Whether the tests pass inside the builder's sandbox on macOS (they make git repositories in the temp folder and listen on localhost) is unknown. The comment gate only sees a comment that starts a line. The verifier's prompt speaks of a running app; for Achentic there is none, and the done-check is a test or a command. Not set up on the Mac mini.

On the Mac mini the same day: the clone is at `~/work/projects/Achentic`, `status` registered it and mission control lists it beside learn-japanese-anki; `status --repo ~/work/Achentic` is refused. `sh scripts/gates.sh` there gave 116 of 117: `orchestrator/test/parallel.test.mjs` compared a path under `/var/folders` with git's answer under `/private/var/folders`. The test now makes its folder under the real path of the temp folder. That fix has passed on Linux only until it is pulled and run on the Mac.


## Dependabot: one quiet standard, here and in the template (2026-12-19)

Why: Dependabot's pull requests were too much noise. `.github/dependabot.yml` now asks for version updates once a month, major versions only, as one pull request per ecosystem (the workflows here, npm in `template/`). `template/.github/dependabot.yml` gives every new project the same for its npm packages and workflows. Fixes for known vulnerabilities are not on the schedule: they open as soon as an advisory lands, one grouped pull request per ecosystem.

What was run: `sh scripts/gates.sh`, all passing; both files parsed as YAML.

Not proved: Dependabot has not read either file yet. Dependabot alerts and security updates are switched off in this repository's settings, so no vulnerability fix opens until they are switched on; a session cannot change that setting.

## Documentation standard and the documentation writer (2026-12-19)

Why: the three repositories shared no documentation shape, and each README said things its code no longer did. One standard now lives in `template/scripts/docs-standard.json`, `template/scripts/check-docs.mjs` checks a repository against it, and the orchestrator runs a documentation writer after the browser drive and before the verifier in any repository that has both files.

What was run: `sh scripts/gates.sh`, all passing. New in `orchestrator/test/check-docs.test.mjs` (25 tests): the template's own pages pass; twenty-two seeded faults each fail with the message for that fault (a missing page, a stray Markdown file, sections out of order, front matter, a source that does not exist, a dead link or anchor, a page the index leaves out, a listed word, sentence and paragraph length, a code block with no language, a `$` prompt, a failing `sh check` block, heading rules, a bare URL, empty link text, the line limit); words in code and in decision records are let through; `--affected` names the pages whose sources a branch changed. New in `orchestrator/test/docs.test.mjs` (7 tests, fake agent): the writer runs between the checks and the verifier with its personality and the affected pages in its prompt; a writer that edits code has its commits discarded and is asked again in the same session; a missing note is asked for; a check that fails twice goes back to the builder; the usage limit pauses the ticket; a builder that edits the standard is blocked; a project's own role file replaces the built-in one. `npm run gates` and `npm run docs` in `template/` both pass.

Not proved: the writer has never run with real Claude, so what it writes, what it costs and how often it needs its second try are unknown. No existing repository meets the standard yet: Achentic's own pages, learn-japanese-anki and chenanime each need an adoption change before the step does anything there. The sentence splitter is a regular expression and can miscount around abbreviations. Sentence case in headings, the README's title and status line, and whether a page mixes kinds are left to the verifier. An arena judge that ignores the five asked headings writes a decision record the check rejects. `sh check` blocks run outside the agent sandbox, with the same trust the gates already have. Mission control shows the writer as a Documentation role in the Test column; that was checked in tests, not looked at in a browser.

## A finished run publishes its own pull request (ACH-7, 2026-12-20)

Why: on 2026-12-20, five finished tickets sat in a draft pull request until a person marked it ready, which the owner took for a failed auto-merge; the owner's rule for this machine is that finished tickets merge without anyone stepping in. `review`'s pull request lookup also only worked when the base branch happened to share the published branch's name, true for Achentic but not for a project whose published branch keeps its own name.

What was run: `orchestrator/lib/publish.mjs` (new) pushes the base to `ACHENTIC_PUBLISH`'s branch, opens or edits a pull request's tracked block, and marks it ready once `queue()` is empty; `syncBase` fetches `origin` and, after the published branch's pull request merges, rebases anything committed to the base since the last push onto the default branch's new commit (so a ticket merged locally in between rides along), or merges the default branch in while the pull request is still open. `review.mjs` now looks the pull request up by the published branch, falling back to the base. New `orchestrator/test/publish.test.mjs` (10 tests) against a local bare repository as `origin` and an extended fake `gh` (`orchestrator/test/fake-gh.mjs` now also plays `pr list/create/edit/ready` and `repo view`): the setting off touches nothing; a draft opens naming what it waits for; a later push rewrites the tracked block, keeps the rest of the body and marks the draft ready; `review` finds the pull request by the published branch with a different base; a non-fast-forward push is refused and logged; a failing `gh` is logged; a squash merge brings the base level and deletes the branch; a ticket merged locally after the push rides along and only it carries into the next pull request; a change elsewhere on the default branch merges in without a force push; a conflicting one is undone and logged. `sh scripts/gates.sh`, 174 of 174 (164 before this ticket).

Not proved: never run against a real GitHub repository or a real `gh`; the `gh pr list --json` field names (`state`, `isDraft`, `headRefName`, `baseRefName`, `title`, `body`, `url`) are typed from memory of the CLI, not checked against it. Detecting a merge by asking `gh pr view`'s `state` field for `MERGED` assumes the only merge strategy is the squash merge `.github/workflows/auto-merge.yml` already uses; a true merge commit was not built for. If the state file's record of the last published commit is ever lost, the next sync after a merge falls back to a hard reset of the base to the default branch's tip, which can lose a ticket merged locally in that narrow window; not one of the ticket's named scenarios. A conflicting rebase (as opposed to a conflicting merge) aborts and logs but was not separately tested. Not set up on the Mac mini.

## Mission control no longer files tickets (ACH-8, 2026-12-20)

Why: the owner asked that mission control show the work and take decisions, not file tickets itself. The "+ New ticket" button, its form and the `POST /api/apps/<project>/tickets` route behind it (`fileIdea` in `lib/data.mjs`) are removed; the `inbox` folder and the orchestrator's numbering of what lands in it, by hand or otherwise, are unchanged.

What was run: `sh scripts/gates.sh`, 178 of 178 (174 before this ticket). The old "files to inbox" test in `mission-control.test.mjs` was replaced with one asserting the route answers 404 like any unknown address and never creates the inbox folder; a new test confirms a hand-dropped inbox file still shows as a numberless idea whose detail panel opens; the page-content test gained an assertion that `"New ticket"`, `id="newt"`, `id="form"` and `openNew` are gone from the served markup and script.

Not proved: no browser can start in this sandbox. The done-check's three pixel widths (1440, 1100, 390) and the visual absence of a gap in the top bar were read from the CSS (`#acts` is a flexbox with `gap`, so one fewer child closes the gap by layout) and not seen rendered; the orchestrator's later drive run is the real check for those. Merge, Send back, Reject and Preview were not re-exercised by hand — they sit on code this ticket never touched, and the existing tests for them still pass.

## Mission control gets its own browser check (ACH-11, 2026-12-20)

Why: the orchestrator already runs `node tools/verify/drive.mjs all` after every build and before every merge of a project that has that file, outside the sandbox, but Achentic's own repository had none, so the verifier had marked nearly every page step of ACH-1 to ACH-5 "N/A, no browser". Looking at mission control by hand on 2026-12-19/20 found four things no test had caught, including Overview's heading and first card sitting under the sticky top bar by about 80px at 390px wide. `tools/verify/` (new, zero-dependency, mirrors `examples/tiny-notes/tools/verify/`) drives seven flows (loading, needs-you, arrival, tabs, done, overview, ticket) in a muted headless Chrome at 1440/1100/390px, each `(flow, width)` fully isolated in its own made-up home, port and Chrome profile. The page fix: `--top`/`--tabsh` were hardcoded guesses (72px/35px); they are now measured from `#top`'s and `#tabs`' real rendered height via `ResizeObserver`, so the Overview/All-tickets overlay's offset holds at any width instead of only the width the guess happened to match.

What was run: `sh scripts/gates.sh`, 191 of 191 (186 before this ticket; `mission-control/test/verify-drive.test.mjs`, which the gate's existing `mission-control/test/*.test.mjs` glob already covers — `scripts/gates.sh` itself is protected and was left untouched). The new `expect`/`expectThat` assertion helper (`tools/verify/lib/expect.mjs`) has no CDP/fs/process dependency, so its 5 tests run with no browser and were shown to fail (2 of 5) when `expect` was temporarily reverted to a message naming only one side of the mismatch. A throwaway script (not committed) built a demo home and started mission control against it with no browser: `GET /` answered 200, `/api/overview` listed both demo projects, and the served page no longer contained the hardcoded `--tabsh` assignment. `node tools/verify/drive.mjs <flow>` was run for several flows; each of the 21 `(flow, width)` combinations failed cleanly and identically at the Chrome-launch step ("chrome devtools on port … never answered"), in the `[name] FAIL: …` format `orchestrator/lib/checklist.mjs` already parses, with a correct non-zero exit and no leftover process or temp directory afterward.

Not proved: no headless Chrome can start in this sandbox, so none of the 21 flow/width combinations, the step-6 fix actually flipping the Overview assertion from fail to pass, the 3-minute time budget, or the "nothing asks another host, no console error" check have been seen against a real page. The CSS/JS fix is reasoned from the stylesheet and the measured-height approach (confirmed non-circular: `#top`'s own height no longer depends on `--top` once mobile's `height:auto` applies, and the same var assignment on desktop is a stable no-op), not watched rendering. The orchestrator's own run of `drive.mjs all` after this build is the real check; read `.verify-evidence/orchestrator-drive.txt` for it.

## A preview link on a built ticket's tile (ACH-15, 2026-12-20)

Why: the owner asked for a link right on a built ticket's tile that opens the running app with that change in one click, before and after the ticket merges. `startPreview` now accepts a branch or a commit (a merged ticket previews the merge commit, not its raw branch tip, so later tickets on the base are reflected); `data.mjs` exposes a flat `needsDecision`/`preview` pair and a cheap `previewable` flag on the ticket list; one `<a target="_blank">` link, reused by the tile, the Needs-you card and the merged panel, opens `/?preview=<app>/<id>`, which this page answers with a self-contained wait view (start-or-watch, tail the log, redirect once it answers, say so if replaced or if ten minutes pass) instead of its normal boot. `scripts/preview.sh` runs mission control on made-up, changing data for a hand-written `preview.json` on the Mac mini.

What was run: `sh scripts/gates.sh`, 249 of 249 (244 before this ticket). While fixing the wait view up to run in a browser-free `vm` sandbox (`mission-control/test/support/dom.mjs`, extended with a fake, overridable `Date.now` and `location.search`/`.replace`), it surfaced a real bug: the view read `data.ticket?.preview` from `GET tickets/:id`, which answers the ticket object directly with no `ticket` wrapper, so `pv` was always `undefined` and every wait immediately dead-ended on "no preview" — never starting or watching anything. New `mission-control/test/preview-wait.test.mjs` (5 tests) drives the wait view directly through that sandbox and was confirmed to fail against the pre-fix line (checked by hand, then reverted): an already-answering preview redirects straight to its address with no second start; a ticket with no preview says so and never ends blank; a failed start says so with the server's message; a start still running past ten minutes says so and keeps the log tail; starting a second ticket's preview replaces the first and the waiting tab names the ticket that replaced it. `mission-control/test/review.test.mjs` gained tests for no-preview-configured, the `previewable` flag (ready, blocked-with-commits, blocked-without), and the merged-ticket-previews-the-merge-commit case; `mission-control/test/preview-script.test.mjs` runs `scripts/preview.sh` on a free port and shows it never touches a real-looking `HOME`.

Not proved: no headless Chrome can start in this sandbox, so the new `tools/verify/` flow (tiles, the Needs-you card, the no-side-effect click, no-link-when-unconfigured) was never driven; the orchestrator runs it after this build — read `.verify-evidence/orchestrator-drive.txt`. The 32px/390px link sizing is read from the CSS (`min-height:32px`, block, its own `margin-top`), not measured in a rendered page. The `vm` sandbox mocks `fetch`, `setInterval` and `Date.now` rather than running real timers or a real network call, so the live two-second poll cadence and the real ten-minute wall-clock were not themselves exercised, only the branches they select.

The orchestrator's first real run of that flow failed all three widths on "the Preview link opening a new tab pointed at the preview", timing out at 8000ms with no target ever found. `tools/verify/lib/cdp.mjs`'s `evalExpr`, documented as driving real UI actions such as a click, sent `Runtime.evaluate` with no `userGesture` flag, so Chrome had no user-activation context for the click it ran and silently dropped the `target="_blank"` popup the Preview link opens; every other flow's clicks stay on the same page, where that gap never showed. Fixed by passing `userGesture: true`. New test in `mission-control/test/verify-drive.test.mjs` asserts the outgoing `Runtime.evaluate` call carries `userGesture: true` against a faked CDP socket (no browser needed), confirmed to fail on the pre-fix line by hand. Not proved: no headless Chrome runs here, so whether `userGesture: true` actually makes Chrome open the tab — rather than some other cause behind the same timeout — rests on the CDP protocol's documented behavior for that flag, not on watching the flow turn green; the orchestrator's next run of `drive.mjs all` is the real check.

## GitHub Actions run each check once (2026-12-20)

Why: the owner asked for less repetition between GitHub and the ticket cycle on the Mac mini. CI ran everything twice per change, on the pull request and again on the push to `master`, and its "Sensor tests" job ran two files that "Orchestrator pipeline tests" already runs through `scripts/gates.sh`. A push to `master` after an auto-merge by the workflow's own token starts no run anyway (pull requests 14 to 24 were merged by github-actions[bot] and none got one).

What changed: CI runs on pull requests only, "Sensor tests" is gone, and the actions move to the versions Dependabot's pull request 18 proposed. The template's CI also runs on pull requests only. `auto-merge.yml` also auto-merges Dependabot's pull requests that are not a major version, reads the default branch instead of naming `master`, and leaves `agent/` branches alone, because the orchestrator switches on auto-merge for those itself once a ticket gets its own pull request (ACH-21). The pull request run stays for ticket work: it caught a failure in pull request 23 that had passed on the Mac mini.

What was run: `actionlint` 1.7.7 on every workflow, clean. `sh scripts/gates.sh`, green.

Not proved: the new workflows have not run on GitHub until their own pull request does. The `master-ci-gate` ruleset still requires "Sensor tests" until it is removed there, and no Dependabot pull request has gone through the new auto-merge rule yet.

## A project-declared check, not only a browser drive (ACH-16, 2026-12-20)

Why: every project was checked after a build with the same hardcoded command, `node tools/verify/drive.mjs all`, so a CLI tool or a windowed program got no post-build check at all. `orchestrator/lib/check.mjs` adds `checkLine(config)`, resolved in one fixed order — the `ACHENTIC_CHECK` setting (remembered in `orchestrator.json` like `base`/`gates`/`publish`, `off` sticking), else `scripts/check.sh`, else `tools/verify/drive.mjs all`, else none — used at both points that used to hardcode the drive: the build-time step in `pipeline.mjs` (renamed `verify`→`check`, now skipped and logged nowhere when nothing is declared, instead of always logging a trivial pass) and the merge-time recheck in `decisions.mjs`. Everything downstream follows the rename: the checklist row, the saved `4-test/check.txt` (falling back to `4-test/browser.txt` for a ticket built before this change), `.verify-evidence/orchestrator-check.txt`, mission control's crew step and phase detection, and a new `docs/09-declaring-a-check.md` with three worked examples. Mission control also gained a `publish` field read from `orchestrator.json` and used to flip two sentences in the ticket panel from "nothing is pushed" to naming the branch a run pushes to, for a project with `ACHENTIC_PUBLISH` set.

What was run: `sh scripts/gates.sh`, 257 of 257 (247 before this ticket). The work was split into two independently-reviewed halves (orchestrator core; mission control and docs) built by two subagents in parallel on disjoint files, then integrated and gate-checked by the session that owns this report. New `orchestrator/test/check.test.mjs` drives `runOnce` through a real `scripts/check.sh` and was confirmed to need the change: a passing check logs `"check passed"` and commits `4-test/check.txt`; a failing one (`exit 1`) sends the builder back with the check's own output and the message `Check (sh scripts/check.sh) exited 1`; a check given a 200ms timeout against a `sleep 5` script is sent back saying it timed out; `ACHENTIC_CHECK=off` skips a present, passing `scripts/check.sh` entirely, with no evidence file and no `4-test/check.txt` written. A `checkLine` unit test proves the fixed order, including the explicit setting beating either file and `scripts/check.sh` beating `tools/verify/drive.mjs` when both are present. `orchestrator/test/orchestrator.test.mjs`'s ordered-log test lost its `"browser drive passed"` line, proving a project with none of the three now logs nothing for the check step, where it used to log a line for a step that silently did nothing. Mission control's new `publish`-field test proves the three cases (set, `"off"`, unset) read back as the branch, `undefined` and `undefined`.

Not proved: the new `tools/verify/flows.mjs` assertion (the ticket panel says "Check" and not "Browser check"/"browser drive", and shows the no-publish wording for the demo fixture) was never driven — headless Chrome cannot start in this sandbox; the orchestrator runs `drive.mjs all` after this build and the output lands in `.verify-evidence/orchestrator-drive.txt` (mission control's own self-test keeps that file name; it is a different thing from the per-project `.verify-evidence/orchestrator-check.txt` this ticket renamed). The three worked `scripts/check.sh` sketches in the new doc page were written to the shape the resolver expects and gate-checked for no-comments, but none of them was run against a real CLI tool or windowed program — there is no such project in this repository to run them on. The reworded sandbox and `ACHENTIC_CHECK` prompt text was read for sense, not sent through a live Claude run.

## The verifier's own limit pauses the ticket instead of blocking it (ACH-17, 2026-12-20)

Why: on 2026-12-20 ACH-8 had passed its build, the gates and the check on attempt 2 when the verifier's run hit the account's session limit; `pipeline.mjs`'s `verdict()` only ever `block`ed on a failed run, so the ticket (and seven that depended on it) sat blocked for three and a half hours until a person retried it, which also reran the builder for nothing. `verdict()` now matches the limit message the builder and the documentation writer already match and pauses instead, recording the commit (`verifying: HEAD`) it paused at. `work()`'s resume path, when that field is set, calls a new `reverify()` instead of restarting the attempt loop: it re-runs only the verifier at the same attempt number (so no attempt is spent), and reruns the gates and the check first only if the branch's HEAD moved since the pause. `arena.mjs`'s router, researchers, critics and judge each got the same check (`routed`/`judged` now return a `paused` signal instead of silently degrading to the fast path, a dropped researcher or "no decision"); `arena()` turns any of those into the same `pause` kind `work()` already knows how to wait out. The `LIMIT` regex moved from `pipeline.mjs` into `limits.mjs`, which already owns limit-message parsing, so `arena.mjs` reuses it instead of a second copy; the attempt/check-running loop that `attemptOnce` and `reverify` share was pulled into one `runChecks` helper instead of being written twice.

What was run: `sh scripts/gates.sh`, 267 of 267 (257 before this ticket). New tests in `orchestrator/test/unattended.test.mjs`: a verifier limit pauses, not blocks, with the "continues by itself" notice and a `Continues at` time (fails against the old `block`); resuming re-verifies the same build without a further builder call and without the attempt count moving (checked against `calls()` and `state.tickets[ID].attempts`); the gates (and, by the same `changed` flag, the check) are not rerun when the branch is unchanged but are rerun when a commit is added to the paused branch before resuming (checked against an append-only counter the test's own `scripts/gates.sh` writes outside the repository); a verifier failure that is not a limit message still blocks as before; a ticket depending on a verifier-paused one starts and merges in the same `runAll` call once the first merges. New tests in `orchestrator/test/arena.test.mjs`: the router, a researcher, a critic and the judge each pause the ticket on a limit message instead of falling back to the fast path, dropping that researcher, or leaving the builder to choose; the existing non-limit failure cases in that file (`error: true, result: "quota"`) were read again and confirmed to still take the old silent-degrade path, since "quota" does not match the limit pattern. Mission control needed no change: `mission-control/test/run-state.test.mjs` and `run-status.test.mjs` already prove `status: "resume"` renders as "Paused" with its continue time for an arbitrary `reason` string, and `data.mjs`'s `needsDecision` (read, not changed) is `true` only for `"review"`/`"blocked"`, never `"paused"`.

Not proved: no headless Chrome in this sandbox, so mission control's own rendering of a verifier- or arena-paused ticket (as opposed to the unit-tested state mapping) was not watched; the orchestrator's `drive.mjs all` run after this build is the real check for that, in `.verify-evidence/orchestrator-drive.txt`. The "branch changed" path in `reverify` was exercised with a hand-added commit on the paused branch between two `runOnce` calls, not with the catch-up-from-another-ticket path that moves a branch in the parallel/worktree flow; no scenario in the ticket's done-check calls for that combination. Steps 3 and 7 of the done-check (the wait rules and mission control's rendering) rest entirely on code this ticket did not touch — `settle()`'s pause branch, `runAll`'s wait loop, and `data.mjs`'s status mapping — proved by reading them, not by a new end-to-end run against the verifier/arena paths specifically.

## A merging ticket's browser check, missing since ACH-22, and one bug it would have caught (ACH-24, 2026-12-21)

Corrects ACH-22 (2026-12-20): that ticket's own report claimed its project check "covers steps 1-4 and 6 of
the done-check at those widths". That was false — the non-author verdict (`docs/work/ACH-22/4-test/verdict.md`)
caught it: no file under `tools/verify/` named a merging ticket, and the demo fixture had none, so the 33
flows the orchestrator ran never rendered one. Everything else in ACH-22's build held up; the gap was the
missing flow, not the feature.

What changed: `mission-control/test/support/demo-home.mjs`'s `achentic-tools` project now carries
`orchestrator.json` with `merge: "pr"` and one ticket, `AT-4`, `status: "merging"` with a `pr` field (kept off
`learn-japanese`, whose own `ticket` flow already asserts the non-pull-request wording). A new `merging` flow
in `tools/verify/flows.mjs` drives that ticket through every item of ACH-24's done-check at 1440, 1100 and
390px: the Deploy chamber card's badge and pull-request line and link, absence from Needs you, the panel's
line/link and disabled Merge/Send back/enabled Reject, All tickets' status text, the Deploy-not-Done phase
count, and that nothing overlaps the viewport.

Reading the rendering code against that done-check this time (not just against ACH-22's own, narrower one)
found a real bug the new flow would have caught: `cardItem()`'s narrow-width path, meant to save space on a
ready/blocked card by moving its status tag into the meta row, did the same for a merging card — dropping the
pull-request number and link entirely at 390px, leaving only the plain "In pull request" badge. Fixed by
exempting `merging` from that swap, reusing the same ellipsis-safe `.tm` span already used for other cards'
secondary text. A new test (`mission-control/test/run-status.test.mjs`) pins this at a narrow width by setting
the page's own `G.narrow`, now exposed from the test sandbox (`mission-control/test/support/dom.mjs`) the same
way `S` already is; it was confirmed to fail against the pre-fix line.

What was run: `sh scripts/gates.sh`, 305 of 305 (304 before this ticket). The new test was checked against the
unfixed `cardItem()` by hand (reverted via `git stash`, rerun, restored) and failed on the missing pull-request
line, as expected.

Not proved: no headless Chrome in this sandbox, so the new `merging` flow itself — the one thing this ticket
exists to add — has never driven a real page; the orchestrator's run of `drive.mjs all` after this build is the
real check, read `.verify-evidence/orchestrator-check.txt` for it. Whether the 390px fix actually avoids
overlap in a rendered browser (as opposed to the flow's own `getBoundingClientRect` assertions once that run
happens) rests on the same unrun check.

## Nothing a ticket's build can take over the live mission control or outlive the build (ACH-25, 2026-12-21)

Why: on 2026-12-21 the builder of ACH-24 started `node mission-control/server.mjs` by hand in its worktree to
look at the page. With no settings it took `127.0.0.1:4400`, the live mission control's port, and read the
live `~/.achentic`. The live one listens on `0.0.0.0:4400`; a process that binds the wildcard address and one
that binds the specific loopback address at the same port can both succeed, and the OS then routes loopback
traffic to the more specific bind — so every request over loopback went to the builder's copy for 35 minutes,
and it answered `400 ENOENT` once the worktree was removed from under it. The process had detached and
survived the end of the build.

What changed: `orchestrator/lib/proc.mjs`'s `portEnv` now also sets `ACHENTIC_MC_PORT`, `ACHENTIC_MC_HOST`
and (when the config carries them) a throwaway `ACHENTIC_HOME`/`CLAUDE_CONFIG_DIR`, so every process a run
starts for a ticket — builder, documentation writer, verifier, gates, the check — gets them, whether the
ticket builds alone or alongside others. `pipeline.mjs`'s new `attemptConfig` makes the port block and the
two throwaway directories (under `$ACHENTIC_HOME/<app>/attempt-homes/<ticket-id>/`); `endAttempt` reaps
stray processes and removes them, called from `dropTree` (worktree builds) and from `handle`'s `finally`
(the single-ticket path, which previously had no port or isolation at all). `proc.mjs`'s new `reapByCwd`
finds every process whose cwd is under a directory — `lsof -a -d cwd +D <dir> -Fpc` on macOS, `/proc/*/cwd`
on Linux — and SIGTERMs it, then SIGKILLs whatever is still there five seconds later, one log line per
process. `mission-control/server.mjs` now also claims `127.0.0.1` on its own port whenever `ACHENTIC_MC_HOST`
is `0.0.0.0` or `::`, so a second copy's loopback bind gets "address in use" instead of shadowing it; if the
loopback address is already taken when it starts, it prints which process holds it and exits without binding
the wildcard address either (see the 2026-12-21 follow-up below for the exact order, revised after a Linux
CI failure). The builder's and verifier's shared prompt text now says "never use port 4400, mission control's
own" alongside the port range it already named.

What was run: `sh scripts/gates.sh`, green. `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs
intake/test/*.test.mjs mission-control/test/*.test.mjs`, 313 of 313 (306 before this ticket). New
`orchestrator/test/proc.test.mjs`:
`portEnv` carries the new variables and never 4400 (fails on the old `portEnv`, which exports none of them);
a real `node mission-control/server.mjs`, started with that env while the test process's own
`ACHENTIC_HOME` pointed at a fixture home holding one real project, answers on its assigned port with an
empty `/api/overview`, not 4400 and not the fixture's project; `reapByCwd` ends a detached, session-less
child process whose cwd is inside a temporary directory and leaves an identical one outside it running
(confirmed on this sandbox's Darwin; the `/proc`-based Linux branch is read, not run, here — CI's
`ubuntu-latest` runner exercises it for real every time the gates run there). New
`mission-control/test/loopback-guard.test.mjs`: starting on `0.0.0.0` makes a second explicit
`127.0.0.1`-only bind at the same port fail while the first still answers over loopback; a loopback address
already held when starting on `0.0.0.0` rejects before the main server ever reaches `listening`; a
non-wildcard host claims nothing. The existing `orchestrator/test/parallel.test.mjs` and
`orchestrator/test/orchestrator.test.mjs` suites, which drive the worktree and single-ticket paths
end-to-end against a fake builder, were re-read against the new port/home/reap behaviour and still pass
unchanged, including the one that pins the exact ports and cwds builders see.

Not proved: the Linux half of `reapByCwd`, as above — reasoned from `/proc` being the standard way, and
exercised by CI, not by hand here. Whether `lsof`'s exit code 1 for "nothing matched" (checked by hand once)
holds across lsof versions on a machine other than this one. That a real, unsandboxed orchestrator run would
actually have stopped the ACH-24 incident end to end — this is a unit-level and one-process-level proof that
the pieces work, not a second live mission control stood up on the Mac mini to watch it fail to take over.

### Follow-up: PR #32's "Orchestrator pipeline tests" failed on Linux CI (2026-12-21)

Why: `listenGuarded` bound the explicit `127.0.0.1` loopback socket *before* the real `server.listen(port,
host)` call. On macOS, binding `127.0.0.1:<port>` and then `0.0.0.0:<port>` both succeed as distinct sockets.
On Linux, a wildcard bind is refused once a more specific address on the same port is already bound, with no
exception for same-process ownership — so the second `listen` failed with `EADDRINUSE: address already in
use 0.0.0.0:<port>` on `ubuntu-latest`, never on this Mac.

What changed: `listenGuarded` now probes `127.0.0.1:<port>` with a throwaway bind-then-close first (catching
a genuine prior holder before the main server ever starts, so done-check 3's "does not start half" still
holds), then does the real `server.listen(port, host)`, then calls `claimLoopback` for real. A failure at
that last step is now swallowed rather than reported: by the time it runs, the probe already proved loopback
was free a moment earlier, so the only thing that could make the explicit claim fail now is the wildcard
bind this same call just made covering it — Linux's behaviour, decided by what happened, not by
`process.platform`. `mission-control/test/loopback-guard.test.mjs`'s first test was reordered to match
(`server.listen` first, then `claimLoopback`, tolerating `EADDRINUSE` there) and re-verified; its two
neighbours needed no change since they exercise `claimLoopback` directly, not through `listenGuarded`.

What was run: the full `node --test` suite (313/313) and `sh scripts/gates.sh`, both green. Two real
end-to-end runs of `node mission-control/server.mjs` on this Mac, ports 7161 and 7162 (outside the
orchestrator's own range, inside this ticket's 7160-7169): a second real process against a live wildcard
one exits 1 printing the holder's pid while the first keeps answering 200 on both the wildcard and loopback
address; a bare TCP holder pre-bound to loopback makes mission control exit 1 before printing its "mission
control on http://..." line at all, i.e. never half-starts.

Not proved: the Linux "wildcard bind refused while a more specific bind on the same port already exists,
even from the same process" rule is reasoned from the CI failure message and Linux's documented bind
semantics, not run on a Linux box here — the next `ubuntu-latest` run of PR #32's checks is the real proof.

## A phone layout for mission control, written and never seen (ACH-27, 2026-12-21)

Why: this sandbox cannot start a browser, so the whole phone layout — a new `@media
(max-width:600px),(max-height:500px)` block, a bottom bar, a left-edge rail of lamps, a reflowed All
tickets list, a full-screen Needs you and ticket panel — was written and reasoned about from the markup,
the CSS cascade and the existing `@media (max-width:820px)` rule it sits next to, never rendered. The new
`phone` verify flow (`tools/verify/flows.mjs`) and its `layoutSound` helper (`tools/verify/lib/layout.mjs`)
were written the same way: they read as correct CSS/JS and they pass `node --check`, but no run of
`node tools/verify/drive.mjs phone` has happened anywhere, in or out of this sandbox.

What changed: see `docs/work/ACH-27/3-build/report.md` for the full list. In short, the wall's existing
`.col`/`.phd`/`.chb`/`.tl` DOM is reused and reflowed rather than rendered twice; a new `#pbar` bottom bar
calls the same `setNeeds`/`setOverview`/`setBooks` functions the desktop buttons already call; a duplicate
`#census-m` mount lets the role census scroll away on phone from the same `sync()` call that keeps the
pinned one current; `drive.mjs` and `cdp.mjs` learned to let one flow declare its own sizes and ask for
touch, so `phone` runs once, on one page, moving through six sizes in place, the way ACH-29's `tablet`
flow (already named in `tickets/ready/ACH-29.md`) is expected to as well.

What was run: `sh scripts/gates.sh` (327/327) and the full `mission-control` suite directly, both green —
these execute the page's own inline `<script>` through `mission-control/test/support/dom.mjs`'s small DOM
shim inside a real V8, which caught two real bugs (`matchMedia(...).addEventListener` missing on the
shim's fake media query list, and `MutationObserver` missing from the shim entirely) before they could
reach a real browser. Two new static source checks in `mission-control.test.mjs` cover the Safari/safe-area
meta tags and the `vh`→`dvh` fallback pattern by reading the page text; they do not prove it renders.

Not proved: everything that only a running Chrome can show — whether anything actually overlaps, whether
`:has()` (used twice, to collapse an empty wall level and to pin the ticket panel's action bar only when a
button is usable) is supported by the Chrome `harness.mjs` launches, whether the six sizes' screenshots
look like one shaft rather than something squeezed or lost, whether the pinned-chrome budget (22%/40%) and
every 44px control actually measure out that way. And, named directly by the ticket: nothing about what a
real iPhone or the iOS Simulator does differently from an emulated Chrome page — Safari hiding and showing
its own bars as the page scrolls, the notch, the home indicator and `env(safe-area-inset-*)` actually
resolving to something nonzero. Nobody has checked this on a real iPhone or in the iOS Simulator.

### Correction: ACH-25's throwaway `CLAUDE_CONFIG_DIR` broke every real run (ACH-31, 2026-12-21)

ACH-25's "What changed" above says `portEnv` sets a throwaway `CLAUDE_CONFIG_DIR` alongside `ACHENTIC_HOME`,
following its ticket's wording, and that this was covered by `proc.test.mjs`. What was actually seen, tried
by hand on this machine the same day: `claude -p` with an empty `CLAUDE_CONFIG_DIR` answers "Not logged in ·
Please run /login" and nothing else, since the real credentials, plugins, settings and the session a later
attempt resumes all live there. No test caught it because every pipeline test here uses the stand-in agent
in `orchestrator/test/fake-claude.mjs`, which does not care whether it can sign in. The running copy of the
orchestrator was held on the commit before ACH-25 until ACH-31, below, removed the folder. `handle`'s
cleanup had the same shape of problem: it reaped every process under the whole app repository, not only
what the attempt itself had started.

## Builders keep their own Claude sign-in, and the cleanup after an attempt ends only what the attempt left behind (ACH-31, 2026-12-21)

What changed: `portEnv` (`orchestrator/lib/proc.mjs`) no longer sets `CLAUDE_CONFIG_DIR`; `attemptClaudeHome`
and the folder it made are gone from `pipeline.mjs`'s `attemptConfig`. `CLAUDE_CONFIG_DIR` now reaches every
agent process exactly as it reaches the orchestrator itself, since `portEnv` already builds the agent's
environment from `{...process.env}`. `reapByCwd` (`proc.mjs`) gained `before` (a pid snapshot) and
`orphansOnly` (true only if a candidate's parent is process 1, read via a new `parentOf`); the one-at-a-time
path in `handle` (`pipeline.mjs`) now snapshots `pidsUnder(repo)` before the attempt starts and passes both
to `endAttempt`, so cleanup there only ends a process that is new since the attempt began and has been
orphaned, not every process whose cwd happens to be inside the shared repository. The worktree path
(`dropTree`) is unchanged: it still ends everything under the worktree, since nothing there predates the
ticket or belongs to anyone else.

What was run: `sh scripts/gates.sh`, green. `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs
intake/test/*.test.mjs mission-control/test/*.test.mjs`, 329 of 329 (326 before this ticket). New tests, each
checked to fail against the pre-change code: `proc.test.mjs` — `portEnv` carries the orchestrator's own
`CLAUDE_CONFIG_DIR` unchanged and sets none when there is none (fails on the old code, which still
overwrote it from a stale `attemptClaudeHome`-shaped field); `reapByCwd` with `before`/`orphansOnly` spares
a process that predates the attempt and one with a living parent, and ends only a newly orphaned one (fails
to import on the old code, which has neither option). `orchestrator.test.mjs` and `parallel.test.mjs`: one
pipeline test each, one-at-a-time and worktree, where the stand-in agent writes down the
`CLAUDE_CONFIG_DIR`, `ACHENTIC_HOME`, `ACHENTIC_MC_PORT` and `ACHENTIC_MC_HOST` it was started with; both
fail on the old code (the agent sees the throwaway claude folder, not the value set in the test).

Not proved: that a real `claude -p` keeps a usable sign-in through this change — no test here starts the
real binary, by design (`CLAUDE.md`: "Do not start `claude` in a test"). That is proved only by the try on
this machine on 2026-12-21 that found the original bug, and will be proved again by the first real
orchestrator run after this ticket merges. The macOS half of the new orphan filter was exercised by hand on
this machine using `lsof`'s `R` field for a process's parent pid, not `ps`: this build's own command sandbox
returns `EPERM` for `ps` and `pgrep` even called directly through `execFileSync`, apparently as a deliberate
guard against an agent listing other processes on the host, so `parentOf`'s Darwin branch was written and
tested against `lsof` instead, matching the binary `pidsUnderDarwin` already shells out to. The Linux branch
(`/proc/<pid>/status`'s `PPid:` field) is read, not run, here, the same caveat ACH-25 already recorded for
`reapByCwd`'s Linux half; CI's `ubuntu-latest` runner exercises it for real every time the gates run there.

## The run watches its waiting pull requests all the time, and says what failed (ACH-30, 2026-12-21)

What changed: `syncMerging` (`orchestrator/lib/ship.mjs`) no longer skips every merging ticket when the
checkout is busy; `reconcile` takes a `safe` flag and only the two branches that touch git (a merge
settling, bringing a branch up to date) wait for it, CLOSED and a failed check run every tick regardless.
`watchMerging` (`pipeline.mjs`) polls `syncMerging` on a `setTimeout` chain around the build phase only —
`handle()` alone, or the `Promise.all` of worktree builds inside `handleTogether`, never the land phase —
at `pollDelay` (30s, 5 minutes after `gh` fails, both from new config fields). Its stop function is `async`
and awaits any in-flight tick before returning, so a tick already switching branches cannot race `land()`.
`failureDetail` now pulls each TAP `not ok` line and its indented block, and five lines either side of any
other line holding "error" or "FAIL", capped at 120 lines with the job name as a header, falling back to
the old 60-line tail when nothing matches. `runAll`'s merging-wait no longer spends `ACHENTIC_MAX_PAUSES`;
it has its own budget, `ACHENTIC_PR_WAIT_MINUTES` (60 by default), read from the oldest `updatedAt` among
waiting tickets. `land`'s notice now reads "pull request #<n> opened, auto-merge requested" instead of
"merged" for a ticket that only started shipping.

What was run: `sh scripts/gates.sh`, green (334 of 334, up from 326 before ACH-31's own count changed and
this ticket's own new tests). New `ship.test.mjs` tests, checked to fail against the pre-change code (the
whole file fails to import, since `pollDelay` does not exist there yet): a failed check and a closed pull
request on two already-merging tickets both land while a third ticket's single build still runs; a merge
GitHub makes while a worktree build runs settles during that build because the main checkout stays idle on
the base, proved by asserting at least two `pr view` calls during the window, not only the round's own;
the TAP-log extraction test from the ticket's own done-check, byte for byte; the two budget tests (ends
after `ACHENTIC_PR_WAIT_MINUTES` of no change; 20 waits do not end a run whose `ACHENTIC_MAX_PAUSES` is 2).

Not proved: anything against real GitHub — the sandbox this ticket was built in can reach only localhost
and the npm registry, so every claim above rests on `fake-gh.mjs` and real wall-clock `setTimeout`s standing
in for GitHub's own timing. In particular: whether 30 seconds is often enough margin against a real check
run's latency, and whether `gh run view --log-failed` on a real failing Actions run is shaped the way the
new parser assumes (tab-separated `<job>\t<step>\t<timestamp> <text>` lines); the ticket's own `TAP` example
is tested verbatim, but a non-TAP test framework's failure shape is only covered by the plain
error/FAIL-line fallback, untried against a real log. Starting a ticket freed up mid-round, rather than at
the next round's start, is explicitly out of scope per the ticket and is not attempted.

## Builders see the check: every failure first, and the check on request while it builds (ACH-38, 2026-12-22)

What changed: `finding()` (`orchestrator/lib/proc.mjs`) replaces `ship.mjs`'s old `relevantLines` and the
plain `tail(output, 60)` in `pipeline.mjs`'s `command()`/`check()`: a line holding FAIL, FAILED, `not ok`,
`Error:`, `AssertionError` or `node --test`'s `✖`, in any case, except a zero-count summary, leads a block
of up to 20 lines after it, stopping at the next `[name]`/`ok`/`not ok` line; blocks from every failure
combine in order, capped at 120 lines with a count of what was left out, followed by the output's last 15
lines, deduplicated against what is already shown. `attemptOnce` now also races a `watchRequests` loop
against the builder's own run: `.verify-evidence/check-request` appearing is answered, within a poll of
300ms, by running the declared check (or one flow of it, by replacing the check line's last word) and
writing `.verify-evidence/check-result-<n>.txt`, up to 6 per attempt; `proc.mjs`'s `run()` takes an optional
`AbortSignal` so the builder finishing kills an in-flight requested check the same way a timeout already
does. The builder's prompt (`agents.mjs`) now says how to ask, the shell line for waiting, and that a
screen-changing ticket should ask and read the result before calling itself done.

What was run: `sh scripts/gates.sh`, green (354 of 354). New `finding.test.mjs` (the ticket's own example:
the FAILED line and its five detail lines before 280 passing lines; several failures in order; the 120-line
cut with its count; each marker kind, case-insensitively; the zero-count exclusion; the 60-line fallback;
the deduplicated 15-line tail) and `check-request.test.mjs` (a request answered mid-build, logged as one
line starting and one ending with its exit code; empty vs. one-word vs. malformed request content; the
sixth request answered and the seventh refused; a requested check that times out; a requested check ended
because the builder finished first, with the usual post-build check still running after; no check requested
for a project with none declared), each checked to fail against the pre-change code. `fake-claude.mjs` grew
a `requests` field (write the request, busy-wait for its numbered result, repeat) to drive this without any
real model call. The existing TAP-log test in `ship.test.mjs` was updated: under the new, deliberately
case-insensitive marker, a `# fail 1` summary line now correctly leads a block too, so its assertion moved
from "the filler line after it never appears" to "the hundreds of unrelated ok lines around it do not".

Not proved: whether `0.3s` (the request poll interval) and `10s` (the ticket's own "sees it within ten
seconds" bound) leave enough headroom against a real `claude -p` builder's own output buffering and a real
check script's startup cost — every test here drives `fake-claude.mjs`, a synchronous stand-in, not a real
Claude session reading the shell line from its prompt and running it. Whether a real check script's own
children escape the `SIGKILL` sent to its process group on an aborted or timed-out requested check is the
same limitation the existing build-timeout kill already has, untested against anything but the single-level
`sleep` used here. The orchestrator's own log lines bracketing a requested check are the only thing meant to
keep mission control's idle/working read of the builder's transcript from misreading that gap as idleness;
no code in `mission-control/reporter.mjs` was touched or needed changing, since that reading already comes
from the builder's own transcript activity, not from the orchestrator's log — this is inferred from reading
`reporter.mjs`, not demonstrated against a running mission control instance.

## ACH-28: the ticket pop-up

The orchestrator's first real-browser run found every flow but `merging` still checking the
removed `body.has-detail` class instead of the `<dialog>`'s own `.open` — fixed in the next try by
switching every flow to `document.getElementById('detail').open`, along with the `preview` flow's
stale `[data-more]` click (Preview is no longer hidden behind More on a Needs-you card) and
`reloadGuard`'s use of a non-blocked ticket to test the note field (`#dnote` only renders for a
blocked ticket now; switched to LJA-5). Not re-run in a real browser after that fix, since this
sandbox still cannot start one — argued from the failing run's own evidence (`merging`, already on
`.open`, passed) and from reading every other flow's call sites, not demonstrated. Still not run in
any browser: the `<dialog>`'s focus trap and tab-cycle, the `::backdrop` click-to-close,
`history.back()`/Escape/the close button each closing it and restoring scroll and focus, the
two-column break at 948px of viewport width, the phone full-screen layout and its pinned action
row, and the Needs-you "stopped run" fix actually opening Overview in a real page. The two flows
this ticket's done-check names, `ticket-popup` and `needs-you-open`, were still not written. The
"waiting for your decision, automatic merging is off" line a `review`-status ticket shows has no
exercised producer: no CLI command creates a merge or reject decision once mission control's own
buttons are gone, only `POST .../decision` does, which nothing in the new page calls with those
actions any more; the line is reasoned from the orchestrator's own `ACHENTIC_AUTO_MERGE` README
text, not verified against a fixture that reaches that exact state.

A second real-browser run found the `reload` and `reload-guard` flows still failing after the above
(21→6 of 43): `openDetail()`'s own `history.pushState` call doubled the `#` it passed (wrapping
`hashFor()`'s already-`#`-prefixed return in another `` `#${...}` `` template), corrupting `S.app`
into `"#learn-japanese"` once reloaded, which `renderTabs()`'s unknown-app guard then reset to
`""`; and `reload-guard` set `#dnote`'s value before `loadDetail()`'s async fetch had drawn it.
Both fixed and covered by a new unit test (`project-choice.test.mjs`) against a new
`history`/mutable-hash mock added to `test/support/dom.mjs`, which had none before (so no unit test
could have caught a hash-building bug, only a real browser could). Still not re-run in a real
browser after this second fix, for the same sandbox reason as above.

A third and fourth real-browser run, each read and acted on with check-request, found and fixed:
`ticket-popup` and `needs-you-open` not registered at all; both written, registered, and iterated
against check-request until `ticket-popup` passed clean, surfacing two real page bugs on the way
(the dialog's own pop-in animation read mid-transition, and native `<dialog>` not actually wrapping
Tab back to the first control on its own — fixed with the page's own `keydown` handler); `#dnote`
still named in four places in `reload-guard`, missed by the original rename because this exact fix
was added afterward, from memory; `needs-you-open`'s "new error" item unreachable in any flow
because `monitoring.json` is only ever written by a tracker-starting helper no flow had called
before; and the flow's own wrong assumption about which Needs-you item sorts first, fixed by
removing whichever one the page actually reports rather than a hardcoded guess. All now confirmed:
`node tools/verify/drive.mjs all` via check-request, `drive: 47 flow(s) passed`, exit 0, 5 minutes 28
seconds. The dialog's focus trap, close mechanics, two-column break, phone layout, the Needs-you
fixes and the two new flows are no longer reasoned-only — a real headless Chrome ran all of it and
every flow passed, with screenshots read. Still not demonstrated in this sandbox, and still reasoned
only: the "waiting for your decision, automatic merging is off" line (unchanged from the first
entry above — no flow or fixture reaches that exact state, and no CLI command creates a merge or
reject decision once mission control's own buttons are gone).

## ACH-44: the ticket pop-up finished (2026-12-23)

Run: `sh scripts/gates.sh` (456 tests, green) and, through check-request, `node tools/verify/drive.mjs all`
(50 of 50 flows, 6 minutes 9 seconds). The new assertions were first run on the old page and failed for the
button, the checklist, the stale preview and the phone layout.

Not proved: anything on a real phone, with a finger or with a real safe-area inset; a real project's preview
command being stopped and started again on its own port (the flow's preview is a few lines of Node that die
at once); and a branch that moves while its preview is still building, where the waiting tab would keep
waiting until its ten minutes are up.

## The public repository names no machine and no account of the owner's (ACH-45, 2026-12-23)

What changed: the real host name, the account's home folder, the live address and the owner's name are
gone from the tracked files. `private-names.test.mjs` fails on the next host name or home folder, naming
the file and the line only. `orchestrator/lib/shareable.mjs` cuts the paths in what the orchestrator saves
under `docs/work/` and `docs/adr/`, in the notes it adds, and in what it sends to GitHub.

What was run: `sh scripts/gates.sh`, green. `private-names.test.mjs` on the repository before the change
named the four files that held the host name, and passes after it. `shareable.test.mjs` drives a whole
ticket with `fake-claude.mjs`, with a gate and a check that print an absolute path of the checkout and one
in the home folder, and sends a pull request text through a stand-in for `gh`; both tests failed before
the change and pass after it.

Not proved: the real orchestrator has not run with this yet, and no real pull request was made with it. The
test does not look for the owner's name or the live address, because it would have to hold them; the ticket
templates ask for it instead. What a builder writes into its own notes, and a ticket's text from mission
control, is not cut. The git history still holds the old text; nothing was rewritten.

## ACH-46: only a run shows as working (2026-12-23)

Run: `sh scripts/gates.sh` (green, also after merging master with ACH-45) and, through check-request,
`node tools/verify/drive.mjs all` (every flow passed). `mission-control/test/lock-holders.test.mjs` was also
run on the old source: 17 of its 18 tests failed, with the merged ticket shown as `building` in Deploy.

Not proved: the real hourly check against a running mission control; a running copy updated while a run
holds the lock (only the pid-only lock that run leaves is tested); and a page poll landing exactly as a
program unlocks.

## ACH-47: guides that are true today (2026-12-23)

Run: `sh scripts/gates.sh` (480 pass); the project's check through check-request before and after (the same 50 flows pass);
`orchestrator/test/guides.test.mjs` with a wrong link and a made-up setting added to a guide (fails, naming both lines);
`knip` and `tsc --noUnusedLocals` on a copy of the code.

Not proved: that every sentence in the guides is true. A second agent checked them against the code once and found 20
false claims, which were corrected without a second check. Commands that need Claude, GitHub, Docker or `sudo` were only
read. The click paths in the Uptime Kuma, GlitchTip, GitHub and Discord pages were not followed.

## ACH-48: every run names the model it was billed on (2026-12-23)

Run: `sh scripts/gates.sh`, green. `billed-models.test.mjs` takes a ticket through every role with
`fake-claude.mjs`, whose output holds two models, and runs `setup/status.sh` on a made-up home. The new
tests failed before the change and pass after it. `node tools/verify/drive.mjs all`, run outside the
sandbox: 50 flows passed, with both model names read on screenshots at 1440x900 and 390x844.

Not proved: a real billed run started with the repository's two default models; and what an installed Claude
program does with a model name it is too old to know.

After the reviewer's FAIL: the costliest model was named as the run's own, but helpers often cost more. The
run's own model is now the one of the asked name. Run read-only over the 58 builder records with two models
in two real projects, compared with each lead session's transcript: before 12 right and 46 wrong, after 58
right. Not proved: an asked name that matches no billed model (a machine that points `sonnet` at another
family) still falls back to cost order.

## ACH-29: touch and iPad (2026-12-23)

Run: `sh scripts/gates.sh` (ok, 499 tests, with `master` merged in) and `node tools/verify/drive.mjs
all` via check-request (51 flows passed, about 7 minutes). The `phone` flow against the page of
2026-12-22 (`6db3424`) failed its new legend and notice assertions.

Not proved: **nobody has checked this on a real iPad or iPhone.** Sizes and touch are headless
Chrome emulation. Safari's pressed state, tap flash, double-tap zoom and focus zoom are reasoned
from computed styles only; the flow asks for a pressed-state CSS rule and `touch-action`, it does
not press anything. The update bar and the login box are switched on by the flow, not reached
through a real update or a refused request. "Hide log" and "Show less" are not measured. The
"Paused" tip is tapped with a scripted click and a made-up wait, not a real one. The strip tips
(day costs, uptime checks, phase counts, activity line) are opened by a scripted click too; nobody
has scrolled the 60-line uptime tip with a finger.

## ACH-50: a ticket that continues has its unfinished work (2026-12-23)

Run: `orchestrator/test/kept.test.mjs` with `fake-claude.mjs`, one ticket at a time and side by side; the two
pause tests failed on the old code with the continued checkout holding the base files and no new file.
`sh scripts/gates.sh`, green. `claude -p --resume <unknown id>`, signed out in the sandbox, printed
"No conversation found with session ID" and exited 1 without JSON.

After the verifier's FAIL: the new tests for a refused merge (local conflict, pull request behind the base,
push that fails) and for an empty repository inside the checkout all failed before the fix. After the second
FAIL: seven tests for a `kept/<id>` branch left behind, old work replayed over a killed run's commits, and an
empty stash all failed before the fix.

Not proved: a real pause at the account's limit followed by a real resumed conversation; what a signed-in
`claude` prints for a session it cannot resume; a real process kill (the tests put the paused entry back after
a continue, which is the state a kill leaves); and a real GitHub pull request. Seen and left as it was, both
older than this ticket: merging an unjudged ticket with a review note on the pull request route crashes on the
missing verdict file, and one ticket at a time an empty repository left in the clone holds the run at "working
tree is not clean".

## ACH-51: ticket work never fills the disk (2026-12-23)

Run: `sh scripts/gates.sh` with an empty folder as TMPDIR: 523 tests green, the folder empty after
(before the change: 499 tests, 402 entries left, 73 s against 50 s now). `node tools/verify/drive.mjs
all` through check-request: 52 flows passed. With real Chrome, one `tabs` run (three browsers) left
the counts of app copies, socket folders and updater folders as they were.

Not proved: no real sandboxed Claude program was started with its own `CLAUDE_CODE_TMPDIR` and inline
`--settings`; what it does was read from the 2.1.212 binary. No disk alert reached Discord. No real
Chrome was killed by the time limit. The disk was never actually filled: free space and the failed
write are made up in the tests.

## ACH-52: a merged ticket leaves one decision log entry (2026-12-23)

Run: `sh scripts/gates.sh`: 565 tests green. `node tools/verify/drive.mjs all` through check-request:
53 flows passed. `orchestrator.mjs tidy` on a copy of this project's clone and home: as it stood,
nothing to remove (the clone had already been cleared and no merge was a week old); with 0.0001 days
of keeping and `agent/<id>` re-created for the 50 merged tickets, 100 branches and 330 saved outputs
(9.2 MB) went, 100 lines reached the restore list, and a second dry run listed nothing. Tracked files:
634 on `master`, 295 here.

Not proved: nothing ran against real GitHub (`gh` is made up in the tests), so neither the bring-over
pull request nor the second push that adds the pull request's number was seen to auto-merge. Docker
was made up too. The other project was not tried, not even a copy. No real reviewer wrote a
`DECIDED:` line. This ticket is merged by the orchestrator that does not have it, so its own work
files leave the main branch at a later run.

After the first review: `sh scripts/gates.sh`: 572 tests green; all 53 flows passed. A project whose
documentation standard rejects `docs/ADR.md` (`learn-japanese-anki`, and every project from
`template/`) keeps its ticket files and gets no log until the owner adds the file to the `ignore`
list in `scripts/docs-standard.json`. The note above did not say so. The reviewer saw 28 tickets come
over on a copy of the other project once the line was there. Not proved: no project was run with the
line added by the owner, and a preview that starts between its checkout and recording itself could
still lose the checkout to the tidy step.

After the second review: the log entry now keeps the ticket's `Short name:`, which the "Merged" alert
had lost. `master`'s alert watcher and this branch's, fed the same 50 merged tickets through the
made-up GitHub, posted identical titles and sentences. 574 tests green, 53 flows passed. Not proved:
no card reached Discord.

After the fourth review: the log was not newest first with tickets open side by side, because joining
two logs lifted the shared entries too. Three tests (pull requests, local merges, the join) and one for
the bring-over failed first and pass now. 578 tests green, 53 flows passed. Not proved: two tickets
that merge on a later day than their pull requests were prepared are dated and placed right on the
machine at once, but on GitHub only with the next ticket's pull request.

## ACH-49 taken back: the helpers are removed (2026-12-23)

The eleven helpers paid from API credit were taken out by reverting pull request #73, on the owner's decision: Achentic or a question
in chat already does what they were for. They never made a real request to Anthropic. Two things from that pull request stay: `GET /api/recent`,
and the lock that several processes cannot hold at once.

## ACH-54: the Achentic logo and icons on mission control (2026-12-23)

Run: `sh scripts/gates.sh` exit 0; all 54 flows of the project check passed. `brand.test.mjs` fails 7 of 9 on the old page
and server and passes 9 of 9 now. The old page test was narrowed to allow the three icon links and no other `<link>`.

Not proved: no real iPhone home screen, no real screen reader (only the role and label of the logo were read), no browser
but Chrome, and nobody looked at the icon in a browser tab.

## ACH-53: tickets built side by side (2026-12-23)

New pipeline tests in `ship.test.mjs` (two with a local changelog clash in `parallel.test.mjs`
and `ship.test.mjs`) use the stand-in for GitHub and real git repositories. With each behaviour switched off in a copy (log join,
changelog join, levelling the base, settling the log's pull request during a round, the gate skip in both directions, the
no-check watch) its test failed. Mission control's `merging` flow passed at 1440, 1100 and 390 with a stuck pull request.

Not proved: anything on GitHub itself: how late `mergeable` is recomputed after a push, that auto-merge survives the run's push,
and that a real `gh pr view` lists no check for a pull request whose workflows did not start. Nothing ran on Linux, with a real
builder, or on a project whose check needs files that exist only in the main checkout.

## ACH-57: nothing left behind after a run (2026-12-24)

Run on macOS with stand-in agents. The state folder of a running orchestrator was removed, or made read-only, and one signal sent:
the agent, its child and the two processes it had left were gone, with one log line each on the run's output. A worker made to
throw in the middle of a stop still ended them. A builder, a documentation writer and a reviewer each left detached processes,
with a deaf child, in their temporary folder (once deleted) and in the checkout; the gates and the next agent saw none of them.
Each of the three fixes was switched off alone in a copy, and its tests failed.
A review then showed that a worker crash lost what the agent had left: two processes ended with no log line. Three tests
for that, for a blocked worker and for what finished gates had left failed before the fix and pass with it. The keeper's cases use stand-in status output.

Not proved: a really full disk, anything on Linux (the ` (deleted)` suffix of `/proc` is handled, not run), a real Claude agent
or its sandbox, and a real pull request merging while the keeper watches. With one ticket at a time, a program the owner detaches
in the project's folder while an agent works is taken for the agent's and ended.

## ACH-56: a stopped run stops its agents (2026-12-23)

Run on macOS with the stand-in agent: `stop.test.mjs` starts the real command line and stops it with SIGINT, SIGTERM or SIGKILL
while a builder, reviewer, documentation writer, gate run or check hangs. Each of them, and a child in a process group of its own,
ignores SIGTERM. With the signal handler taken out the tests named "stop 1" fail; with `recover()` switched off those named "stop 3", "stop 4"
and "stop 8" fail. One stand-in run ended 2.4 s after SIGTERM, and the next run finished its ticket. Ctrl-C in a terminal also
reached the orchestrator's own git command and blocked the ticket, so git now runs outside the terminal's process group.
The services' `PATH` has no `/usr/sbin`, so `lsof` was not found there: a test with that `PATH` left the agents alive until
`lsof` was called by its full path. The older clean-up after each attempt had been finding nothing in such a run.

Three faults were then reproduced and fixed, each with a test that failed before. A hanging `git push` held up the stop, the 13 s
limit and a second signal, because the run waited for it without listening: pushes and fetches now run beside it and are ended.
A git command on this machine still blocks, so the run works in a second thread and the first one listens; with a commit hook that
hangs, one signal ended the run after 13 s and two ended it at once, both with exit 1, and the next run finished the ticket. Without
that thread both tests were still waiting after 60 s. A second signal missed what had lost its parent to the first one; the
listening thread now notes what the run started when the first signal comes.
After a crash the next run ended every parentless process in the main checkout, also one that had nothing to do with it; now it ends only what the scratch folders and the tickets' worktrees identify. A clean stop
missed a parentless process in the agent's scratch folder. As a build can now begin during a fetch, the checkout is looked at again
after it; two tests change a file during the fetch, and without the second look that change was lost.
After a hard stop, a review repeated in the same words left `close()` with nothing to commit and the next run exited 1; it now skips that commit.
A non-author then showed that 13 s is too long: with two tickets side by side, a hanging commit hook in one kept the other's agent
alive past the ten seconds the ticket allows. The run now ends hard after 8 s; the test for it failed with 13.

A second non-author then cut a run off while its own git command merged or rebased in the main checkout: the checkout stayed
half done and nothing built again. A slow commit hook was enough, and once a plain kill. 90 random trials (two tickets, auto-merge,
hooks of 0.15 s, the run killed, stopped or double-signalled after 0.1 to 3.6 s, then three more runs) left 10 unfinished on the
commit before the fix and none of 90, then none of 180, after it. Git now marks the main checkout before it changes it, and the
next run puts a marked checkout back. A clean stop first left the mark behind, and the next run stashed a file written there
in between; a test holds that.

A third non-author then had the next run reset away a merge made by hand: a merge that conflicted left its "unchecked" note
behind. The note now names the merge's own subject, a refused merge is aborted and drops it, and with publishing on the
clean-up now runs before the base is synced. The stash of a cut-off merge had the ticket's name, so the tidy step dropped it,
with any file edited in between. Each has a test that failed before.

Open: `ship.test.mjs`, "a failed check and a closed pull request…", depends on the run's first look at a pull request coming
within 150 ms of its start. With 4 busy loops it failed 1 time in 16 on master and 6 in 16 on this branch; the trace of a
failing run shows that first look reading the failure already. The test was not changed.

Not proved: a stop with a real Claude builder; the `/proc` reading on Linux; a machine that went down in the middle of a git
command; a stop during a real pull request on GitHub, or while a real network connection hangs (a local hook stood in for it).

## Releases on request (ACH-58) — 2026-12-26

Run, on the build machine, against the stand-in for GitHub and stand-in apps (a shell script as the deploy command, a local web
server as the app's address):

- `sh scripts/gates.sh`: exit 0.
- `node --test orchestrator/test/release.test.mjs orchestrator/test/alerts.test.mjs`: all pass. By done-check step: 1 "a merged
  pull request gives one Merged card and no version, with and without live.json"; 2 "versions count on from the highest tag";
  3 "--dry-run prints the number, the commit and the notes, and changes nothing"; 4 and 5 "the notes list every ticket once";
  6 "on GitHub the release is a pre-release until it is live", "a base that is not on GitHub"; 7 "a backup that fails stops the
  release", "an address that does not answer"; 8 "a version that does not come up is taken back"; 9 "release --back puts the
  version before", "--back never returns to a version that was gone back from"; 10 the three "--only" tests; 11 "two releases",
  "Achentic is not released while a run is active", "a ticket's builder or reviewer"; 12 `update-running-copy.test.mjs`;
  13 "a live release gives one New version card"; 14 "the first pass of the new watcher posts no card".
- Behaviour switched off on purpose, one at a time, each made its test fail: the watcher releasing per pull request (step 1), no
  putting back (8), `--only` releasing the tip and `--only` skipping the gates (10), old pull requests not silenced (14).
- `node tools/verify/drive.mjs all`, run by the orchestrator on request: 2 of 54 flows failed (the waiting changes carried their
  ids in a hover-only tooltip), then 54 passed.
- One full run of the gates had one failure in `ship.test.mjs`, "a failed check and a closed pull request … handled at once",
  a test with fixed delays; it passed alone, with its whole file, and in the next full run.

The notes of one stand-in release with all three groups:

```
## New

- You get AP-1. (AP-1, #1)
- You get AP-2. (AP-2, #2)

## Improved

- You get AP-3. (AP-3, #3)

## Fixed

- You get AP-4. (AP-4, #4)
- You get AP-5. (AP-5, #5)

**All changes:** https://github.com/me/app/compare/v1.0.0...v1.1.0
```

Not proved: a release against real GitHub (`gh release create` and `edit` with these flags, the tag starting an app's image
workflow); a real app in Docker put live and put back; a real launchd restart of mission control and the watcher by the script;
a release command that is killed while it waits (its version then stays unfinished: no card, and its changes are listed again).

## Development copies (ACH-59), 2026-12-26

What was run:

- `sh scripts/gates.sh`: ok, 701 tests. Done-check steps and their tests: 1, 2, 5 (data kept), 7 (one checkout) "a project with
  development.json gets a copy"; 2 "a merge made on the remote is followed"; 3 "a new state that does not start" and "never
  answers"; 4 "several merges close together"; 5 "a data folder that is, holds or lies inside" and "does not start a copy on
  production data"; 6 "comes back after a crash" and "what a run ends behind its agents"; 7 "with less room" (two) and "the log
  stays under its limit"; 8 the two release tests; 9 and 11 `mission-control/test/development.test.mjs`; 10 "the Merged card
  links"; 12 `install-services.test.mjs`.
- Behaviour switched off on purpose, one at a time, each made its tests fail: the wait for an answer (3), the refusal of
  production data (5), noticing a crash and ending processes at a stop (6), the refusal of changing requests (11), the release
  reading the copy (8).
- `node tools/verify/drive.mjs development` and `view-only` on request: passed at 1440, 1100 and 390.
- One full run of the gates had one failure in "two tickets already merging", a test with fixed delays; it passed alone and in
  the next full run.
- One stand-in project on ports 7163 to 7165, merge APP-2 comes up, merge APP-3 does not:

```
08:43:48.962Z [merged APP-2]
08:43:49.538Z starting bf145ab on port 7165
08:43:49.781Z bf145ab (APP-2) answers; the copy now runs it
08:43:49.903Z [merged APP-3]
08:43:49.962Z ended pid 78375 (node)
08:43:50.540Z starting 992ee01 on port 7164
cannot start: missing setting
08:43:50.862Z alert: app-development: app: the development copy did not take APP-3, and the one before it keeps running
address still answers: ok
```

Not proved: the service under launchd, including a restart of the machine and whether a stop ends every copy within launchd's
time limit; a real app behind the private network's web server, and websockets through the forwarder; an app in Docker as a
copy (stopping ends the processes of the command, not a container it started); Achentic's own view-only copy on the real
tickets; a fetch from real GitHub; a Discord post to a real webhook; `sh setup/status.sh` with a real copy; a full disk.

## ACH-59 sent back: the gates failed on a timing test, 2026-12-26

The gates failed at `ship.test.mjs:166`, `'merging'` where `'resume'` was expected. The test changes the fake GitHub 150 and
300 ms after it calls a run and takes the run's first look to be over by then. When the look is later, it already sees the
failed check, the same run resumes and ships `001-thing` again, and the ticket ends `merging`. A temporary trace showed this.

What was run, with the one-minute load average of a 10-core machine that other tickets were using:

| Code | Load | Result of the full gates |
|---|---|---|
| this branch | 7 to 54 | 1 to 3 timing tests failed in each of the runs |
| base `fe46a51` | 31 to 11 | the same merging test and two other timing tests failed |
| base `fe46a51` | 6 to 7 | one other timing test failed |
| base `fe46a51` | 6 to 3 | ok, 683 tests |
| this branch | 3 | ok, 701 tests |

- On the base, the merging test alone passes, and fails the same way when only the run's first look is made 400 ms later.
- No file that test runs is changed by this ticket, and the new keeper tests had ended 30 s before it started.
- A repair of the test (change the fake GitHub once the third build has started, not on a timer) passed three times, and with
  the later first look. It is not applied, because a ticket's build does not edit a test to get the gates green. It is in
  `docs/work/ACH-59/3-build/ship-test.patch`.

Not proved: that the gates pass under load. The same is true of the base. The other timing tests that failed, "a requested
check that outlasts the time limit" and "merges into the base while its slower sibling is still building", were not traced.

## ACH-59 sent back again: the whole browser check outlasted its ten minutes, 2026-12-26

No flow failed. The check was cut off during `development-1100`. From the start and end times in the flow logs, the flows that
existed before this ticket took about 592 s of the 600 s, and this ticket's `development` and `view-only` added about 29 s.
The first try's own `all` request had ended in "Timed out." for the same reason, and was wrongly put down to the request.

- `tools/verify/drive.mjs` now has two runs under way at a time. No flow and no assertion changed.
- "two runs are under way at once" in `verify-cleanup.test.mjs` failed before the change (one browser after 15 s) and passes
  with it, and shows that a signal still ends both browsers.
- `drive.mjs all` on request, on the change: 60 of 60 passed; 315 s from first to last flow, 629 s of flow time added up.
- `sh scripts/gates.sh` after it: ok, 702 tests, at a load of 3 to 4.

Not proved: the check on a heavily loaded machine. It was run once, at a load of 2 to 4; flows that wait for fixed times might
fail with less processor to share between two browsers.

## Taken-back changes and what is really live (ACH-60) — 2026-12-26

Run: `sh scripts/gates.sh` (exit 0, 695 tests); the release tests (33 pass; the tests for the refusal, the not-known state and
the failed active-run check each fail with that behaviour switched off); the `overview` flow at 390, 1100 and 1440 wide; and a
stand-in project with a live command: release, release, `--back`, merge, `status`, release (refused, nothing changed), release
`--with-taken-back`, `status`. Its notes read "New: order history" and "New, live again: one-tap buy". The run of every flow in
one go ran out of the runner's time after 45 passing; `needs-you-open`, `merged`, `guard` and `brand` then passed one by one.

Not proved: a double failure of a real app in Docker; the progress output of real `docker` or `git` against the filter for
reasons (the test uses made-up lines); a real `pgrep` that fails; the reason on a real Discord card; `disk`, a flow not run.

Later the same day the gates failed on timing tests that this change does not reach. `ship.test.mjs` "two tickets already
merging" also failed on the base commit (2 of 6 idle, 6 of 6 with 20 busy processes) and `check-request.test.mjs` "outlasts
the time limit" failed there 1 of 6 with 40. Both race fixed delays of 150 to 600 ms. They were not edited. Open: a ticket
that makes them wait for the event they mean.

The `ship.test.mjs` race, second look: with its two timers set to 0 and 1 ms (a late first look, no load) the test fails 3 of
3; a version whose third builder waits until both pull requests are handled passed 5 of 5, and 3 of 3 with every `gh` call
1 s slow. Run on a copy; the test on this branch is unchanged, and the gates still exit 1 on it (694 of 695). Not proved:
the changed version inside the full suite.

After ACH-59 was merged into the branch: `sh scripts/gates.sh` ok, 715 tests, load 3 to 4; `drive.mjs all` on request, 60 of
60 flows. A test that a release with a development copy refuses a taken-back change failed against ACH-59's "nothing newer"
check and passes now. Not proved: the race above is unchanged, so a busy machine can fail the gates again; no release was run
against a real development copy.

After a non-author FAIL (ACH-60): three stand-in runs where a failed deploy puts back a commit with no version, Compose-style
progress around an error, and an app that accepts and never answers, each a test seen failing first. Then `sh
scripts/gates.sh` ok, 720 tests, and `drive.mjs all` on request, 60 of 60. Not proved: real Compose output; a commit command
that hangs (the Overview still waits up to 10 s); a release while it is not known what is live and the app names no commit.

After a second non-author FAIL (ACH-60): tests for a failed version that still ran and was then taken out with `--back`, an app
put back by hand, `deploy` removed while it was not known what is live, and six error lines among progress, each seen failing
first. Then `sh scripts/gates.sh` ok, 724 tests; `drive.mjs all` 60 of 60; and a real `git fetch --tags` that refused a tag
showed its `! [rejected]` line in the reason. Not proved: real Compose output; `--back` while the app names no commit after a
double failure does not mark the failed version as taken back.

After a third non-author FAIL (ACH-60): a table of six states (nothing taken back, taken back, an agreed release failed and
put back, both deploys failed with the address silent, answering, or no commit named), each also after a second `--back`;
`pgrep` ended by SIGKILL, SIGSEGV and SIGTERM; reasons with an early or a stray error word; and a real `git pull`. All seen
failing first, except the table's three states that already held. Then `sh scripts/gates.sh` ok, 736 tests, and
`drive.mjs all` 60 of 60. Not proved: real Compose output; a `commit` command slower than two seconds.

After a fourth non-author FAIL (ACH-60): tests for a release and a `--back` that failed both ways without the app moving, a
project with no version yet, and git's detached-head advice, each seen failing first. Then `sh scripts/gates.sh` ok, 741
tests; `drive.mjs all` 60 of 60; and both of the verifier's walks on a stand-in with the real `update-running-copy.sh`
(`launchctl`, `nc` and `pgrep` faked). Not proved: a double failure where the app names no commit still counts the failed
version as possibly run, whether or not it did.

After a fifth non-author FAIL (ACH-60): two long reasons on the "Not up yet" card, an unreadable `live.json` and a dry run with
`--with-taken-back`, each seen failing first. Then `sh scripts/gates.sh` ok, 744 tests, and `drive.mjs all` 60 of 60. The card
was posted to a local stand-in for the webhook. Not proved: how real Discord shows it.

## Tests that wait for events (ACH-61), 2026-12-26

16 tests that relied on a fixed wait now end the fake build on the event they are about. On the unchanged code with all 10
cores busy, 2 of 2 runs failed the same two tests; after the change 10 of 10 passed, 744 tests each, 381 to 386 s. All 16 fail
with their behaviour switched off; 15 of the old ones failed under forced timing and all new ones passed. One quiet run took
254.4 s before and 254.7 s after. Not proved: a machine busier than that one or Linux; the short time limits that remain
(200 ms to 3 s) can still be exceeded in principle.

## The board is always one click away (ACH-62), 2026-12-30

Run: `sh scripts/gates.sh` ok, 758 tests. 13 of the 14 tests in `board.test.mjs` were seen failing on the page as it was
before; all pass on the changed one. They run the page's script against a stand-in for the browser, so they prove which view and address follow a
click, not what is drawn. The new `board` flow opens each view in a tab with nothing to go back to and presses every way out
with a real mouse press or key, at 1280, 820 and 390 wide.
`drive.mjs all`, run by the orchestrator outside the sandbox: 61 of 61 flows pass. Against the page as it was before, `board`
fails on points 1 to 5 and 7 at all three widths.

After a non-author FAIL: a tab chosen on the board below an open view, then Forward and the logo, showed that tab's board. A
unit test and a `board` case failed first, at all three widths, and pass with the fix; then `drive.mjs all` 61 of 61.

The headless tab with touch emulation runs no ResizeObserver until a frame is drawn, so the page's chrome heights stayed at
their first values and `board` draws one before it reads or presses. That a browser on screen needs no such help is inferred.

Not proved: a real iPhone or iPad; a tab the browser restored by itself, or one that comes back from signing in; a screen
reader reading the logo; a server that is slow rather than silent. While a ticket is open the keyboard cannot reach the logo;
Escape and × close the ticket.

## A ticket waits only when it needs the result (ACH-63), 2026-12-30

Tickets with waits were built with stand-in agents, among them one project with six waiting tickets (needed, not needed, a
part, covered, a circle, an answer that cannot be read). `sh scripts/gates.sh` ok, 766 tests. With the removal, the no-agent
findings, the rule that a ready ticket does not wait for the check, or the error of the `waits` command switched off, 2 to 7
tests of `waits.test.mjs` fail. `drive.mjs all` passed 61 of 61, with the new `waits` flow at phone, tablet and computer widths.
Not proved: no real agent was asked, so how well it judges a wait is unknown. Check after the merge with
`node orchestrator/orchestrator.mjs waits --repo <app checkout>` on a project whose tickets wait; it changes no ticket.

After merging the board change (ACH-62): `sh scripts/gates.sh` ok, 780 tests; `drive.mjs all`, run by the orchestrator,
62 flows passed, `board` and `waits` among them.

After a non-author FAIL: a run waiting for the check took no new work. Two tests in `waits.test.mjs` failed, then passed;
`sh scripts/gates.sh` ok, 782 tests. Not proved: the wait with the real one-minute interval and a real agent.

## Tickets filed by pull request show at once (ACH-66), 2026-12-31

`sh scripts/gates.sh` ok, 794 tests, 12 of them in `filed.test.mjs` against the stand-in for GitHub. `drive.mjs all` passed
65 of 65, with the new `filed` flow at phone and computer widths. A second agent read the change and found levelling starved
by a view-only copy, a failed levelling that said nothing, hidden number collisions, forks filing tickets and levelling over
an unrecovered merge; each was fixed. Not proved: nothing was asked of the real GitHub, so the fields `gh pr list` returns
(`files`, `isCrossRepository`, `mergeCommit`) are as the stand-in has them. A pull request opened less than a minute before
the inbox is drained can still get the same number; the board then says so. Check after the release by opening a pull request
that adds a ticket and watching the board for a minute.

After merging ACH-65 (the server answers from a worker thread, and the watcher has a thread of its own): a merged ticket
that could not be fetched was not said. Its new test in `filed.test.mjs` failed, then passed. `sh scripts/gates.sh` ok,
802 tests; `drive.mjs all` passed 65 of 65. Not proved: a fetch that fails while `ls-remote` still answers; the test
takes the whole remote away.

## ACH-65: mission control keeps what it read — 2026-12-31

`node --test mission-control/test/fast.test.mjs`: 6 pass; on the code before, 5 fail (the sixth, a change showing at once,
already held). `docs/work/ACH-65/3-build/compare.mjs`: 294 answers equal between the two, ten ticket states.
`measure.mjs` against this machine's state (70, 30 and 14 tickets, load about 4): board filled in 1347–1453 ms before and
245–253 ms after with one page, 2809–4463 ms and 545–726 ms with three; first round 3798 ms and 1795 ms.

Not proved: a browser against the changed server; the live version's load; Linux; a live app deployed by hand with no
release record (it may show up to 5 s late); a git object that arrives without any ref, HEAD or config change.

After merging ACH-63: `waits.mjs` re-read every queued ticket on each request; the new assertion in `fast.test.mjs` failed,
then passed once it read through the kept reader. `sh scripts/gates.sh` ok, 788 tests; `drive.mjs all` 62 of 62;
`compare.mjs` against master 294 answers equal; `measure.mjs` at load 7 to 13: 275–406 ms one page, 594–847 ms three.
At load 22 three pages took up to 2.4 s, over the ticket's one second.

## Worker limits (ACH-64), 2026-12-30

Ran `node --test orchestrator/test/workers.test.mjs mission-control/test/limits.test.mjs` and mission control's `workers`
browser check. The two-project test uses a stand-in agent that counts itself and calls the helper hook. With the numbers
ignored by a running run, the total ignored for steps or helpers, or dead claims kept, its tests fail. Seen later, in a trial
with real agents on 2026-12-31: the installed Claude Code (2.1.212) runs the plugin's hooks for a real helper and refuses on
`deny` (with a total of 2, one of two helpers ran and the builder did the other one's work itself). Not proved: that it
reports the end of a background helper; a restart of the machine; touch on a real device.

## A ticket closes back to its list (ACH-70), 2026-12-31

Ran the tests, the gates and all 68 flows of drive.mjs. The six new page tests and the new return-to-list cases of the board
flow failed on the old page and pass now, at 1280, 820 and 390. Not proved: touch or the Back gesture on a real device,
Safari or Firefox, and a list whose rows are reordered by a refresh while a ticket is open.
A rejected run of this branch had the same `workers` 400 that ACH-69 describes below, and ACH-69's fix is the one kept.
A verifier then found that a ticket numbered while open closed to the board. Two page tests and the `idea` flow failed
before the one-line fix; after it `sh scripts/gates.sh` had 880 tests, 0 failed, and `drive.mjs all` 70 of 70.

## No waiting behind a clash (ACH-69), 2026-12-31

Ran `sh scripts/gates.sh` (846 tests, 0 failed) and the `ticket step` tests with the stand-in agent and stand-in
`gh`; eight of the first nine fail on the code before the change, the stop test passed already. The reviewer then showed
that an owner's merge overlapped another and was lost; three tests for that failed before the fix. `drive.mjs all`
had 67 of 68 flows twice: `workers-1440` logged a 400 in the console. Traced later the same day: `/api/limits` read a JSON file while it was being
rewritten in place, by a run or by the check itself. Both writers now rename into place; then `sh scripts/gates.sh` had
847 tests, 0 failed. Not proved: a real run with real
agents and GitHub; owner decisions during a merge with pull requests; a ticket that starts or merges main while a
merge is being checked there can pick up a merge that is then undone.

## Mission control shows the memory of its machine (ACH-67), 2026-12-31

`sh scripts/gates.sh` ok, 794 tests; `drive.mjs all` 64 of 64, with `memory` and `memory-real`. On the build machine the page said
fine while `sysctl` said 1, memory in use was 0.3% to 3% off `vm_stat` read just after, and the sampler took under 0.7% of one core. With the
stale limit, the single sampler or the pause between readings switched off, the matching test in `memory.test.mjs` fails.
Not proved: tight and critical on a real machine, a real build in the list, the CPU cost over ten minutes of a running server,
and a real phone over the private network. Check after the merge by opening the chip while a build runs.

After a non-author FAIL on ACH-67: every reading ran a blocking `git config` per project. A test with a slow `git` failed
at 3272 ms, then passed; over HTTP with six projects the slowest requests went from 48 ms to the level without readings.
`sh scripts/gates.sh` ok, 795 tests; `drive.mjs all` 64 of 64.

After merging `master` into ACH-67: the memory `probe` could not be sent to the reader and watcher threads, and the top strip
overflowed at 1180 to 1440 wide with the Workers button. Both fixed; `sh scripts/gates.sh` ok, `drive.mjs all` 70 of 70.

## Effort per role (ACH-68) — 2026-12-31

Ran: all test folders (810 pass), `sh scripts/gates.sh` (ok), the `ticket` and `ticket-popup` browser flows, and Claude Code 2.1.212 against a local stand-in for the service: agents and an Opus helper worked at the level Achentic gave, over `max` in the environment, `high` in the personal settings and `xhigh` in the project's. Not proved: anything against the real service, including whether it runs `claude-haiku-5-5` for this account.

## Records in one folder (ACH-81), 2027-01-01

Ran: `orchestrator/test/notes.test.mjs` (39 of 39, with stand-in folders and agents), the test files of the pipeline,
decisions, alerts, releases, shipping and mission control's data and service, the `ticket-popup` browser flow, and
`move-records` on a throwaway clone of this repository: 76 log entries, no line lost. One queue read of that moved
clone started 1,028 git processes (7.0 s) before the fix for the review's finding, and 6 (0.1 s), then 0, after it.
A whole run of one ticket with stand-in agents: 484 git processes and 12.0 s not moved, 533 and 11.6 s moved (one run
each). Not rerun after that fix: release, shipping, side-by-side and mission control tests. Not proved: a real
external disk, the macOS permission question, a launchd service, a real GitHub squash merge, publish or removal pull
request, stopping a moved project's run, and the key check against every kind of key.

## Try again carries on (ACH-72) — 2026-12-31

Ran: all test folders (876 pass), `drive.mjs all` (73 of 73, with the new `try-again` flow at 1440, 1100 and 390), `sh scripts/gates.sh`.
Six new tests fail on the code before the change. Not proved: the words for a real phone or tablet over the private network
(only made-up name lines were read), and a real builder continuing after a press.

## The page's service is no longer a background job (ACH-71), 2026-12-31

Ran: the three new tests in `install-services.test.mjs` before the change (3 fail) and after (7 of 7 in the file pass), and
`sh scripts/gates.sh` (ok, 859 tests). Not proved: that the page answers in about a second under load. No real service was
loaded or measured. `setup/status.sh` reads what the installed file asks for, not the class the loaded service has. The
installed file on the owner's machine still has to be changed by hand and loaded again. The separate-user daemon written
by `setup/agent-user/install-daemon.sh` still asks for `Background`, also for mission control.

## A late ticket's place is free at once (ACH-75), 2026-12-31

Ran: five new tests in `parallel.test.mjs` with stand-in agents, `sh scripts/gates.sh` (ok, 897 tests), `drive.mjs all` (73 of 73).
Before the change the three tests that need the next ticket to start failed, each run alone; the pause and merge tests passed.
Not proved: a real run with real agents. A run that was already going keeps the old loop until it ends.

## Only workers at work are counted (ACH-73), 2026-12-31

Ran: all test folders through `sh scripts/gates.sh`, `drive.mjs all`, and Claude Code 2.1.212 with Achentic's plugin
against a local stand-in for the service: a forked project skill at a full total was refused at the project root, after
`cd` into a subfolder, and from a scratch folder with the repository added. Not proved: anything against the real service;
a forked skill built into Claude Code, which has no file and is not counted; whether one started by a helper shows in the
header.

## The new look of mission control (ACH-77), 2027-01-01

Ran: `sh scripts/gates.sh` (922 tests, exit 0), `drive.mjs all` in headless Chrome (41 flows passed on a second run; in the
first, made while the tests ran beside it, `pages` timed out waiting for a load and passed alone), and
`mission-control/styles/build.sh`, which left `page.css` unchanged. Not proved: a real phone or tablet, Safari, the page
with this machine's own projects and agents, and a screen reader.
After the verdict's fixes: the mission-control tests and `guides.test.mjs` (308 passed) and `drive.mjs all` (41 passed);
the full gates were not run again here.

## One file per agent (ACH-78), 2027-01-01

Ran: `sh scripts/gates.sh` with the fake Claude, and one arena ticket with the code before and after, to compare what each
agent is started with (`docs/work/ACH-78/3-build/arguments.md`). Not proved: anything with the real Claude. Its help and
documentation are the only source for `--tools`, for `model`, `effort` and `tools` in `--agents`, for a helper following
its own level while `CLAUDE_CODE_EFFORT_LEVEL` is empty, and for the hook's `subagent_type` and `file_path`. In the sandbox
the `Bash(...)` patterns of a file do not limit which commands run, as before.

## A log on every ticket (ACH-80), 2027-01-01

Ran: `sh scripts/gates.sh quick` and the test files that cover the change, with stand-in agents and made-up session
records; the full round is left to GitHub. The orchestrator's `drive.mjs all` passed 41 of 41. Not proved: a real run with
real agents, that the real Claude program accepts `--session-id` with the other arguments, and the log of a real ticket.

`node tools/measure-reading.mjs ~/.achentic/Achentic .` on this machine's run list and session records: builder 95 sessions,
middle 7.1%, highest 34.6%; reviewer 193 sessions, middle 4.2%, highest 11.4%. Not proved: old runs are counted against
today's code, code shown by a script, a loop's own variable or a variable set from a command is not counted, and the wait checker is left out.

`waits.test.mjs`, "a ticket filed while a run with nothing else to build waits", depends on the load of the machine: with 26
copies at once it failed every time, with and without ACH-80. Its 8 s limit on the hanging check is real time.

## Achentic sets the number of agents (ACH-76), 2027-01-01

Ran: `sh scripts/gates.sh`, `drive.mjs all` (76 of 76), and a replay of made-up readings through the real `steer` and `admit`
over three projects (`docs/work/ACH-76/3-build/total-log.txt` on the ticket's branch).
Not proved: a run with real agents; the total on real machine readings (the build sandbox refuses `sysctl`); that Claude
sends `utilization` to background runs, and on which scale. Until it does, the plan's use reads "not known".

## Security checks (ACH-87), 2027-01-01

Ran: the test files covering the change and each merge of master, all passing; the full round runs at GitHub. The new tests
were written to fail first. On a copy of `examples/tiny-notes-ts` with its real Biome 2.6.8 and a real `npm audit`, one
planted mistake of each kind was found, and on a busy machine keys took 15-22 ms, unsafe code 204-219 ms, packages
967-1122 ms and all three together 984-1205 ms. Real Biome 1.8.0 to 2.6.8 pass a harmless change. On the code of ten
published packages no new false alarm came with the last changes. `security` over Achentic itself found 0, 0 and 0.
After the eighth verdict: new tests for the stage mission control shows while the judge works and for the time large files
take; a made-up 277 KB file with 3500 followed values went from 35 s to 3 s, and on 1364 real files the findings stayed
the same (none). A real run with a stand-in judge showed the right stage in a real mission control, and the orchestrator's
check passed 41 of 41 flows. Made-up files with thousands of chained calls or assignments are still slower than in step.
After the ninth verdict: five forms judges had named are found and have tests; old and new findings, keys included, did not
differ on 1937 real files.
After the eleventh try: a random value directly beside its word, before or after it, is found by one rule, with a test for
each spelling; 32 random characters were found 200 times in 200 in each of 21 spellings. That rule added no finding on this
repository's files, its commit messages and added lines, or the npm packages installed on the machine. After merging master,
the tests of the merged gate and push code and the orchestrator's check (41 of 41 flows) passed.
After the verdict PASS the branch was brought up to date with master again: the quick gates, 111 tests of both sides of the
merge, `security` over Achentic (0, 0 and 0) and the push guard over the branch passed.
Not proved: a run with real agents; mission control looked at in a browser; a real push to GitHub stopped by the guard; `npm audit` truly offline; how often the
rules raise a false alarm in the owner's other projects. A small set of rules can not find everything, so the judge still looks at every change for security.

## All tests once, at GitHub (ACH-83), 2027-01-01

Ran: the new tests in `orchestrator/test/rounds.test.mjs` with the fake Claude and a fake `gh` that reads a real bare remote,
and the test files in parts (`docs/work/ACH-83/3-build/report.md`).
Not proved: anything at the real GitHub. What `gh` reports for a cancelled or timed-out job, that `gh run rerun` and a close and
reopen start a round again, and that `--match-head-commit` merges under this repository's branch protection are from its
documented behaviour. No real ticket has gone through it, so there are no times before and after. The `ps` path of the
process lookup cannot run in the build sandbox, and no full round was timed on an idle machine.
## The same pages everywhere (ACH-84), 2027-01-01

Run: `sh scripts/gates.sh`; `orchestrator/test/pages.test.mjs` with the fake Claude and a stand-in notes folder; `move-records` and `move-pages` on a copy of Achentic with a fake writer (12 files changed in the preview, page check ok afterwards).

Not proven:

- No real agent ran: what the documentation writer writes, what the judge says about pages, and whether Claude started in a new project knows its rules.
- The sandbox closing the notes folder to a builder is checked as settings handed to Claude, not by a write that the system refuses.
- Achentic's own notes are not written. `move-pages` writes them on the owner's side. It also removes `docs/`, which `guides.test.mjs`, `look.test.mjs` and `CLAUDE.md` still read or name, so change those first.
- `new-project.sh` with a notes folder set was not run by the builder; a judge ran it once with a stubbed `claude`, and it passed.

After merging master: `gates.sh quick`, then `pages`, `docs`, `check-docs`, `billed-models`, `notes`, `agents`, `judge`, `stop`, `limits`, `guides`, `private-names`, `orchestrator`, `parallel`, `decisions` and `check-request` tests, all passing. The full round is left to GitHub.

After merging master a second time: the same files plus `release`, `tidy`, `kept`, `ship`, `reading`, `ticketlog` and the sensor, intake and mission control tests, all passing.

Not proven: the writer that runs after a merge (a clash, or a breaking ticket built while the folder was away) ran with the fake only, and no judge looks at what it writes.
## The disk stays free (ACH-85), 2027-01-01

Ran: `orchestrator/test/cleanup.test.mjs` (14 of 14), `mission-control/test/data.test.mjs` (22 of 22), and
`drive.mjs merged` in headless Chrome outside the sandbox (passed with the description on a finished ticket; failed when
the demo data had no text for it).
Not proved: anything on a machine with real leftovers, so there is no free space before and after and no list of what was
really deleted; real Docker, GitHub and Claude session records (the tests use stand-ins); and `lsof` under the installed
service. After the merge, `orchestrator.mjs tidy --dry-run --repo <path>` on the build machine lists what would go.
After the verdict's fixes: `cleanup.test.mjs` (16 of 16), `log.test.mjs` (24), `data.test.mjs` (22), three release tests,
`drive.mjs live-log` (passed), and `tidy` then `status` on a throwaway project with a stand-in `gh`. Not proved: that real
GitHub serves `refs/pull/<n>/head` to this machine's sign-in; the test pushes that ref into a local repository itself.
After merging ACH-81: `cleanup` (16), `notes` (39), `release` (68), `ship` (52), `decisions` (15), `log` (24), `data`
(22), `preview`, `preview-wait`, `filed`, `mission-control` and `drive.mjs merged` passed. Not proved: the clean-up on a
project whose records are in the notes folder; no test of its own puts the two together.
After the second verdict: `cleanup` (18), `log` (24), three release tests, and `tidy` through the command line with its
output appended to the run log it was cleaning. Not proved: the same while a real keeper writes `keeper.log`. Kept on
purpose: `waits.json` (the wait checker's one sentence per pair of tickets) and `development.log` (the copy's own output).
After the third verdict: `cleanup` (23), `release` (68, one failed and passed after its fix), `orchestrator` (33),
`parallel` (39), `ship` (52), and a real `run --all` with stand-in agents in which `cancel` stopped the builder and a clone
could not delete a branch. After merging ACH-82: `cleanup`, `data`, `workforce`, `mission-control`, `origin`, `door`,
`queue` and `drive.mjs merged` passed. Not proved: a cancel while a real Claude or a real `gh` is at work.
After the fourth verdict: `cleanup` (25), `orchestrator` (33), `stop` (58), `ship` (52), `release` (68), `workers` (24),
`unattended` (23), `notes` (39), `log` (24), `kept` (21), `waits` (19), `queue` (16), `decisions` (15), `lock` (6), the
two sensor files that open state (12), and a real `run --all` with a stand-in `gh` and stand-in agents that kept a
`cancel` made during each of two sleeps. Not proved: a sleep of hours on the build machine.
After merging ACH-79: `cleanup` (26), `judge` (27), `orchestrator` (33), `parallel` (39), `ship` (52), `release` (68),
`docs` (19), `decisions` (15), `data` (22), `mission-control` (16), `agents` with `check-request` and `private-names` (10),
and `drive.mjs all`. Not proved: the clean-up beside a real judge's old copy of the app.
After merging ACH-80: `cleanup` (27), `ticketlog` (14), `orchestrator`, `parallel`, `ship`, `release`, `judge`, `docs`,
`agents`, `check-request`, `waits`, `queue`, `reading`, `stop`, `decisions`, `data`, `mission-control`, `private-names`
and `drive.mjs all`. Not proved: the reading share over a real project once its tickets are released.

## Six points for the judge (ACH-79), 2027-01-01

Ran: the test files that cover the change, all with stand-in agents, after merging master. 34 of the 35 tests that
`judge.test.mjs` and `docs.test.mjs` then held failed on the code before the change. Not proved: anything with a real judge
or a real documentation writer, so no real ticket was judged on an app with screens or without; whether a real judge writes
its rows in the form the code reads; whether its sandbox lets it start both copies; and that a planted hole is found.
## Mission control opens only for somebody who is signed in (ACH-82), 2027-01-01

Ran: eleven tests in `door.test.mjs` (with the check taken out of the server, the refusal tests fail), the mission control
tests with `effort.test.mjs` and `proc.test.mjs`, `drive.mjs all` with the new look (41 of 41), `sh scripts/gates.sh`, and
the same page, reading and button over each way in against a made-up home: this machine, the private network straight and
over its HTTPS address, and the public address with a sign-in answer 200 and 202; the home network and the public address
without a sign-in answer 403. On the build machine the server names the private network at start. A second agent was asked
to get past the check; what it found is closed and tested. After merging ACH-76, ACH-81 and ACH-86: the covering tests (516 of 516) and
`drive.mjs all` (41 of 41); the full gates were left to the orchestrator.
Not proved: a phone or a second computer over the private network, a real Cloudflare Access sign-in (the tests make their
own keys), what Tailscale's HTTPS forwarder really sends, a web page in a real browser trying to reach it, a hostile
device on the home network that forges its address, and the installed service after a release.
## The queue starts by itself (ACH-86), 2027-01-01

Ran, one file at a time with `--test-concurrency=3`: `orchestrator/test/queue` (9), `parallel` (39), `orchestrator` (33),
`alerts` (26), `update-running-copy` (7), `install-services` (7), `run-tickets` with `keep-running` (9),
`mission-control/test/queue` (5), `data` (22), and `sh scripts/gates.sh quick`. All passed. After merging ACH-81:
`notes` (39), `queue`, `parallel`, `orchestrator` and the mission-control `queue` tests again, all passed. In `queue.test.mjs` the real
service took a ticket from an empty queue to a merge without a command, with the fake Claude. The full round is left to
the run. Not proved: launchd loading the service or starting it after a restart of the machine (only the plist's text is
tested), a run or a pause with the real Claude, and the queue over this machine's own projects.
After the verifier's FAIL: `queue` (16, the new ones failed first), mission-control `queue` (5), `arena`, `orchestrator`,
`parallel`, `stop`, `alerts`, `waits`, `docs`, `ship`, `notes`, `decisions` and the quick gates passed. The real service,
commands and server on port 7321 with the fake agent showed the inbox alert, the kept research, no merge while paused
and a start at the next look after Resume. Not proved: that the real Claude can continue a researcher's session after a
pause.

## A command of an agent can not use up the memory (ACH-88), 2027-01-01

Ran: `memory.test.mjs` (a real run of the orchestrator with a stand-in agent, beside a second project's run and a program
started by somebody else), the covering tests, and the browser check (41 of 41). One real run inside the sandbox with a
program growing about 300 MB a second and the limit at 1 GB: above 1 GB at 13:34:40.6, ended at 13:34:40.9. Watching six
agents took 0.38% of one processor over 120 s (348 programs on the machine), and 0.6% over 60 s on the final code. Largest normal commands measured: twelve test
files of this repository 2.5 GB, the browser check under 1 GB, the gates and `npm ci` of the examples and the template
310 MB or less. Not proved: that a real Claude reads the hook's text after a killed command, a run at the 4 GB default,
the full test round's peak, and the Linux reader with memory really in swap.
After the verifier's FAIL (a background script was never watched; some keys were shown): real run with `sh round.sh &`
at 0.3 GB, ended at 510 MB (before: 1500 MB, never ended). Watching took 0.53% over 90 s.
After a second FAIL (a background `head | grep` and a program under `env -i` were never watched): agents now start through a
launcher that makes macOS hold them responsible. The judge's two runs end within 1 s of passing 0.3 GB, before never.
`claude --version` starts through it. Not proved: a real agent run through it (sign-in, privacy permissions, hook text).
After a third FAIL (programs one command left in several groups were counted apart): linked now by session, group and starter.
Real runs at 0.4 GB ended four left-behind workers and two `set -m` jobs and left two separate commands alone. 0.42% over 90 s.
GitHub's run of all tests then failed once, in `review.test.mjs`: it removed its folder while the orchestrator it had started was
still writing there. Reproduced by slowing that tidy-up, gone with a wait for the lock (8 runs of 8 pass). Not proved: GitHub itself.
## Tailscale confirms the private network (ACH-89), 2027-01-01

Ran: `door`, `origin`, `mission-control`, `loopback-guard`, `proc`, `effort` and `docs` tests (80 of 80), `private-names` (2 of 2),
`sh scripts/gates.sh quick` and the orchestrator's `drive.mjs all` (41 of 41). The real server with the real program in the
locked-down environment, where that program gives no answer: the start says so and this machine gets 200. Not proved: a real
answer from Tailscale, the installed service asking it, a phone or second computer, and `tailscale serve`.

## Your yes before unasked work is built (ACH-93), 2027-01-01

Ran: the covering test files, the new `yes` tests among them (607 of 607), `private-names`, `sh scripts/gates.sh quick` and the
orchestrator's `drive.mjs all` (41 of 41). The real server on port 7350 with the fake agent took each of the five cases from
waiting to its answer, with the switch only in the settings file. The first verdict's three faults were reproduced with the
judge's own probes and are gone on the same probes. Not proved: a real Claude answering a question, a real agent stopped by
the real sandbox, the installed queue service, a phone, a request over the machine's own network address on a real network,
the Cloudflare sign-in, and the alert reaching Discord.

After ACH-83 was merged into the branch: 225 and 371 covering tests, `drive.mjs all` (41 of 41), and a throwaway probe that took
a yes-approved ticket through a pull request on a stand-in GitHub, with and without GitHub tests and with records moved or not
(8 of 8 merged, local main level). After ACH-94 was merged in too: 240 and 205 covering tests and `drive.mjs all` (41 of 41).
After ACH-87 was merged in too: 195 and 158 covering tests, `sh scripts/gates.sh quick`, the security check on this ticket's
changes (nothing found) and the flows `needs-you-open` and `waits`. The judge's probes and the pull request probe were not run
again.
Not proved: the same against the real GitHub.

GitHub then ran all tests on that state and 2 of 1294 failed: a page load wrote the list of what was already waiting, and
the page writer's sandbox had a folder closed. After the fix: 160 and 192 covering tests, `sh scripts/gates.sh quick` and
the flow `needs-you-open`. Not proved: all tests together, and the page writer on the real sandbox.

After ACH-88 was merged in: 161 covering tests, its memory tests (15 passed, 1 skipped), `sh scripts/gates.sh quick` and the
flow `needs-you-open`. Not proved: a real Claude started through the memory guard with this ticket's settings.

## The feature list (ACH-94), 2027-01-01

Ran: `features` (orchestrator 6, mission control 1), `effort`, `log`, `private-names`, `decisions`, `release`, `docs`,
`guides` and `mission-control` tests (182 of 182), the sensor tests with `run-tickets`, `ticketlog`, `board` and `data`
(94 of 94), `sh scripts/gates.sh quick` and `drive.mjs all` (41 of 41). On the demo project the command wrote a draft,
took it over and showed all four states. Not proved: a run with the real Claude, how good its list of a real project is,
and a release of a real project moving a feature to live.

## The starter kit and the notes apps are gone, and GitHub's checks have topics, 2027-01-01

Removed `template/`, `examples/` and `setup/new-project.sh`, with their three checks. The files `move-pages` gives a project are
now in `orchestrator/standard/`. `scripts/gates.sh <topic>` runs one of eight topics; GitHub runs all eight side by side. A
failed topic waits for the end of GitHub's run, because its log can be read only then. Ran on the machine: the tests of the
changed files and `sh scripts/gates.sh quick`; GitHub ran all tests on the pull request. Not proved: a real ticket sent back
by a failed topic, and a new project set up by the steps in `setup/SETUP.md`.

## Finished tickets go out one after another, and their tests run once, 2027-01-01

Why: between 17:34 and 18:54 UTC four tickets cost 15 full runs at GitHub, six of them only because another ticket had merged.
A ticket's branch is now pushed when its turn to merge has come, after it took in the base and the judge passed the result.
Ran: the tests of `ship`, `rounds`, `parallel`, `publish`, `decisions`, `review` and mission control's `data` and `queue`, and
`sh scripts/gates.sh quick`; GitHub ran all tests on the pull request. Not proved: real tickets lining up at the real GitHub,
and the change from a run of the old version that left several pull requests open (they are finished one after another).
