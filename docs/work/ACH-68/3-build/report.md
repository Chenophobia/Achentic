# ACH-68 report

## Changed
Every agent gets the level of its role: builder, reviewer, documentation writer and researchers medium, arena judge xhigh, routing call low.
`ACHENTIC_<ROLE>_EFFORT` changes one role on a machine; a ticket's `Effort:` line wins for all but the documentation writer.
The level goes to each agent in its environment and in `--settings`, is recorded per run, and shows in `status.sh` and the pop-up.
`haiku` means `claude-haiku-5-5`.

## Removed or simplified
`--settings` is always passed, so the sandbox-only branch went. The one machine-wide level no longer decides anything.

## Not done: half of done-check 9
There is no page in mission control where a ticket is written. ACH-8 removed it, and a server test and a browser flow assert it stays gone.
I did not rebuild it, so it offers no choice and there is no picture of it. The templates do explain the line.

## Proof
- After merging master: `sh scripts/gates.sh` `gates: ok`, 841 tests pass; `drive.mjs all` 68 of 68.
- `orchestrator/test/effort.test.mjs`: "every role is started at its own level...", "a machine gives one role another level...",
  "a ticket's Effort line reaches every role but the documentation writer...", "the wait checker works at the reviewer's level",
  "a setting that is no level ends a run...", "an Effort line with any other word blocks...", "a paused ticket...", "the machine's status prints...".
- Installed program 2.1.212 against a local stand-in for the service: the command below, run word for word from this file with `xhigh`
  personal settings and `max` inherited, printed `sonnet low low`, `opus medium medium`. With a helper added, the Opus helper sent `low` and `medium` too.
  Before the merge, with `xhigh` project settings as well: same result, and with the change switched off agent and helper ran at `xhigh`.
- Pictures beside this file, before and after, 390 and 1440 wide.

## Failures and how they were resolved
- The guide test rejected the documented settings until the code read each by name. Two older tests expected the old behaviour; updated.
- An empty effort setting printed a blank level in `status.sh`; fixed.
- Merge with master (ACH-64): `agents.mjs` conflicted; each agent now takes a worker seat and also gets its level.
- Reviewer: the command below lacked `claudeBin` and crashed; fixed.

## Not verified
- No real Claude run: the sandbox cannot reach the service. To try it, from a checkout with this change:
  `node -e 'import("./orchestrator/lib/agents.mjs").then(async ({ ask }) => { for (const [model, effort] of [["sonnet", "low"], ["opus", "medium"]]) { const r = await ask({ repo: process.cwd(), claudeBin: "claude" }, { prompt: "Run printenv CLAUDE_EFFORT and reply with only its output.", model, effort, mode: "default", tools: ["Bash(printenv *)"], timeoutMs: 120000, maxUsd: 1 }); console.log(model, effort, r.text || r.error); } })'`
  Set another `effortLevel` in the personal Claude settings first. Expected: `sonnet low low`, then `opus medium medium`.
- Whether the real service accepts Haiku 5.5 for this account.
- The crew list in the pop-up names models without levels; the run rows have both.
- `Effort:` is read from any line of the ticket, as `Arena:` is, and an indented line is ignored.
- `CLAUDE.md` still says `CLAUDE_CODE_EFFORT_LEVEL` sets the level. Tickets may not edit it; it needs a direct pull request.
