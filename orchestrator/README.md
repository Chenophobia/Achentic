# Orchestrator

A plain script, not an AI. Each run takes one ticket from the queue and walks it through the loop. It spends AI quota only on the two steps that need judgment: building and judging.

```
tickets/ready/NNN-slug.md
        │
        ▼
  builder (Sonnet, pstack) ──► checks ──► gates ──► browser verify ──► verifier (Opus, fresh process)
        ▲                        │          │             │                     │
        └──── same session, finding as a bug report ◄─────┴──── FAIL ◄──────────┤
                                                                                ▼
                                                          PASS: ticket closed on the branch, you merge
```

## Use

```sh
node orchestrator/orchestrator.mjs run --repo <app-repo>
node orchestrator/orchestrator.mjs status --repo <app-repo>
node orchestrator/orchestrator.mjs retry <ticket-id> --repo <app-repo>
node orchestrator/orchestrator.mjs decide --repo <app-repo>
```

The app repo is a clone that belongs to the orchestrator. It must be on the base branch with a clean tree, built from `template/`, with both plugins installed in it.

To queue work, commit a ticket to `tickets/ready/` on the base branch. The lowest number goes first.

## Ticket names and files

A ticket is `tickets/ready/<ID>.md`, where the id is the project's initials and a number (`TN-6`). The orchestrator numbers tickets that come from mission control; name one you write by hand the same way, with the next free number. Its title is the first heading in the file. Everything the ticket produces is saved by phase under `docs/work/<ID>/` on its branch. See [docs/08-phases.md](../docs/08-phases.md).

## What one run does

1. Takes a lock. A lock whose process is dead is cleared.
2. Skips if the tree is dirty, the repo is off the base branch, or the daily cap is reached.
3. Creates `agent/<ticket-id>` from the base branch.
4. Runs the builder: `claude -p "/pstack:poteto-mode …"` on the ticket.
5. Checks the branch: there is a commit, the tree is clean, no protected file changed, and the builder's design note and build report exist.
6. Runs the gates, then `tools/verify/drive.mjs all` if the app has it.
7. Runs the verifier in a new process with a different model. It cannot edit; if the repository changed while it ran, the verdict is void.
8. On PASS or PASS+NOTES: saves the ticket, the gate output, the browser output and the verdict under `docs/work/<ID>/`, commits them on the branch, marks the ticket `review`. Once the branch is merged, the verdict file on the base branch is what keeps the ticket out of the queue.
9. On a failed check, gate, verify or verdict: resumes the builder's session with the finding and tries again, three attempts in total.
10. Returns to the base branch, stashing anything left behind, and notifies.

It never pushes or deploys. It merges only when you decide so in mission control, or when `ACHENTIC_AUTO_MERGE=1` and the verdict is a plain PASS.

At the start of every run, before taking a ticket, it applies the decisions you made in mission control (`~/.achentic/<app>/decisions/`): merge, send back or reject. `decide` does only that and is what mission control starts when the orchestrator is idle. See [mission-control/README.md](../mission-control/README.md#your-call-merge-send-back-or-reject). A merge runs `npm ci` if the lock file changed, the gates and the browser drive on the base branch, and is undone if any fails. Each `run` saves its base branch and gate command in `~/.achentic/<app>/orchestrator.json`, which `decide` uses when the variables are not set.

## Several tickets at once

`ACHENTIC_PARALLEL=3` lets one run take up to three ready tickets and build them at the same time. Left unset it is 1, and everything above holds unchanged.

With more than one:

1. Each ticket gets its own checkout, a git worktree in `$ACHENTIC_HOME/<app>/worktrees/<ID>` on `agent/<ID>`, made from the base branch. The app repo itself stays on the base branch the whole time.
2. `npm ci` runs in each checkout when there is a `package-lock.json` (`ACHENTIC_TREE_SETUP` replaces that command). If it fails the ticket is blocked.
3. Each ticket gets ten ports of its own, 4510 to 4519 for the first, 4520 to 4529 for the second and so on (`ACHENTIC_PORT_BASE`). `PORT` is set to the first of them for the builder, the gates, the browser drive and the verifier, and the agents are told to stay inside their ports and never stop a process they did not start.
4. Builder, checks, gates, browser drive and verifier run per ticket exactly as above, all tickets side by side.
5. When all have finished they are landed one at a time, lowest number first. Without auto-merge each passing ticket is marked `review` as usual.
6. With `ACHENTIC_AUTO_MERGE=1` and a PASS: if the base branch moved because an earlier ticket of the same run was merged, the base is merged into the ticket's branch first. A clean merge reruns the gates and the browser drive there. A conflict, or a clean merge that fails those checks, goes back to the same builder session as a finding, and the whole loop including the verifier runs again. Then the branch is merged into the base, where the gates and browser drive run once more.
7. The checkouts are removed. Anything uncommitted in one is stashed first.

The daily cap still counts every ticket started, so a run never starts more than the cap has left. All tickets share one Claude account: three at once use the weekly limit three times as fast, and may hit rate limits a single run would not.

### Tickets that build on each other

Tickets started together all begin from the same base, so one cannot see another's work. If a ticket needs an earlier one, say so in the ticket with a line of its own:

```
Depends on: TN-6, TN-7
```

Such a ticket stays in the queue until every ticket it names is merged into the base branch. This holds with or without `ACHENTIC_PARALLEL`. `status` lists what each waiting ticket waits for.

### A crew on one ticket

Normally one builder works a ticket, and it starts helper agents only when it feels like it, which is rare. A ticket can ask for a crew with a line of its own:

```
Crew: 3
```

The builder is then told to start exactly that many helpers at once before it writes its design note. Each helper traces the code and returns a competing design from a different take, and edits nothing: Minimalist, Sceptic, User advocate, then Architect and Wildcard for a crew of four or five. The builder compares them, records each take and why the winner won in `2-design/design.md`, and builds the chosen design itself. Mission control draws each helper as an extra worker on the ticket card, named after its take.

Two to five is accepted; more is cut to five, and one or none means no crew. The crew is asked for on the first build only, not when a finding is sent back. A crewed build uses roughly three to five times the quota of a plain one and shares the same spending cap, `ACHENTIC_BUILD_MAX_USD`, so keep it for tickets where the design is the hard part. The verifier is unchanged.

## Blocked at once, no retry

- A change to `scripts/gates.sh`, `scripts/no-comments.sh`, `biome.json`, `tsconfig.json`, `knip.json`, `CLAUDE.md`, `.github/` or `.claude/`.
- A change to the `scripts` in `package.json`.
- A builder or verifier run that errors, times out or goes over its spending cap (expired login, quota, runaway run).
- A verifier that changed the repository or gave no verdict line.
- A branch for the ticket that already exists.

A blocked ticket stays out of the queue until `retry` (or Send back in mission control), which keeps the old branch as `stale/<ticket-id>-<time>`. A rejected ticket moves to `tickets/rejected/` and never runs again.

## Settings

Environment variables, all optional.

| Variable | Default | Meaning |
|---|---|---|
| `ACHENTIC_HOME` | `~/.achentic` | State, logs and lock, one folder per app |
| `ACHENTIC_BASE` | `main` | Base branch |
| `ACHENTIC_GATES` | `sh scripts/gates.sh` | Gate command |
| `ACHENTIC_DAILY_CAP` | `3` | Tickets started per day |
| `ACHENTIC_PARALLEL` | `1` | Tickets built at the same time. See "Several tickets at once" |
| `ACHENTIC_PORT_BASE` | `4510` | First port handed to tickets built at the same time, ten each |
| `ACHENTIC_TREE_SETUP` | `npm ci` when there is a lockfile | Command that prepares a ticket's checkout when building several at once |
| `ACHENTIC_MAX_ATTEMPTS` | `3` | Builder attempts per ticket |
| `ACHENTIC_BUILD_MAX_USD` | `25` | Runaway guard for one builder run, API-equivalent. Going over blocks the ticket |
| `ACHENTIC_VERDICT_MAX_USD` | `8` | Same for one verifier run |
| `ACHENTIC_BUILDER_MODEL` | `sonnet` | |
| `ACHENTIC_VERIFIER_MODEL` | `opus` | |
| `ACHENTIC_BUILD_MINUTES` | `60` | Builder timeout |
| `ACHENTIC_VERDICT_MINUTES` | `30` | Verifier timeout |
| `ACHENTIC_GATES_MINUTES` | `10` | Gates and verify timeout |
| `ACHENTIC_DISCORD_WEBHOOK_URL` | unset | Every step is posted to this Discord channel. Unset means log only. See [intake/README.md](../intake/README.md) |
| `ACHENTIC_AUTO_MERGE` | unset | `1` merges a plain PASS into the base branch on this machine, after gates on the base. PASS+NOTES and blocked tickets wait for you |
| `ACHENTIC_SANDBOX` | unset | `1` runs both agents inside Claude Code's sandbox. See [setup/agent-user](../setup/agent-user/README.md) |
| `ACHENTIC_HEARTBEAT_URL` | unset | Pinged with the result after every run. See [sensors/uptime-kuma](../sensors/uptime-kuma/README.md) |
| `ACHENTIC_CLAUDE_BIN` | `claude` | Used by the tests to substitute a fake |

## pstack runs at its defaults

The orchestrator does not restrict how pstack works. pstack may hand parts of a ticket to subagents on larger models, or build competing versions and pick one (its arena). `--model sonnet` sets the lead agent only. Do not run `/pstack:setup-pstack` with a reduced budget unless you want to cut usage.

What that means for usage: a simple ticket has cost $3 to $4 API-equivalent, and the one ticket where pstack ran its arena cost $15 and took 28 minutes. The caps above are set to let that through and stop only a runaway. The daily ticket cap is the brake that protects the weekly limit.

## State

In `$ACHENTIC_HOME/<app>/`:

- `state.json` — ticket status (`review` or `blocked`) and tickets started per day.
- `runs.jsonl` — one line per agent run: role, model, turns, duration, cost. This is the quota record.
- `orchestrator.log` — what happened, one line per step.
- `logs/` — raw output of every agent run.

## Schedule it on the Mac mini

```sh
sh orchestrator/install-launchd.sh <app-repo>
```

It writes a LaunchAgent that runs every 30 minutes and prints the command to start it. A LaunchAgent runs inside the logged-in session, which the Claude login needs, so the Mac mini must log that user in automatically.

Before starting it: `claude auth status` shows the personal Max account, and `node orchestrator/orchestrator.mjs run --repo <app-repo>` has completed one ticket by hand.

## Tests

```sh
node --test orchestrator/test/orchestrator.test.mjs
```

Ten tests drive the whole pipeline against a throwaway git repository with a fake agent: pass, gate failure and retry, three failed verdicts, protected file, edited scripts, dirty tree, meddling verifier, agent error, daily cap, held and stale lock, and two open tickets merged without conflict.

## Not done

- Building several tickets at once has only run against the fake agent in the tests, never with real Claude runs on the Mac mini. Unproven there: that the plugins load in a worktree, how the sandbox treats one, and the rate limits.
- A ticket brought up to date by a clean merge is not judged again by the verifier; only the gates and the browser drive are rerun.
- Sandbox mode covers the agents' commands, not the gates and browser drive the orchestrator runs itself. The separate user that covers those is scripted but not yet set up.
- Tickets come from files, not GitHub issues. It opens no pull request.
- No sensors yet: nothing turns a production error into a ticket.
- One app repo per LaunchAgent; runs for different apps are not coordinated against the weekly limit.
