# Intake: GitHub issues in

Lets you file work from anywhere, with no access to the Mac mini: open a GitHub issue on the app's repository, from any browser or the GitHub app, and it becomes a ticket.

```
you, anywhere ── GitHub issue with the label "agent"
                        │  read every 30 minutes, just before the orchestrator
                        ▼
                 tickets/ready/<ID>.md ──► orchestrator ──► branch for you to merge
```

Every step of every ticket is logged, not posted anywhere. [`orchestrator/alerts.mjs`](../orchestrator/README.md#alerts-to-discord) is the one thing that posts to Discord, and only when a ticket is blocked, a pull request it carries is merged on GitHub, or the app it watches goes down or back up — not for "queued" or "started" or any step in between. See that section for the webhook, its three message kinds and its settings.

## Issues in

```sh
node intake/issues.mjs --repo <app-repo> --github <owner>/<name>
```

What one run does:

1. Reads the open issues carrying the label `agent`.
2. Keeps only those opened by an allowed author. By default that is the repository owner alone.
3. For each one not seen before: writes a ticket with the issue's title and text, commits it on the base branch, logs "queued".
4. An issue from anyone else is ignored and logged once.

The app template ships an issue form, `.github/ISSUE_TEMPLATE/agent-ticket.yml`, with the ticket's fields (Goal, Done-check, Proof wanted, Known). Opening an issue with that form adds the label by itself. A plain issue with the label works too.

### How big a ticket is

Would the owner describe both pieces of work as the same result, in one sentence? If yes, they are one ticket, even across several screens — "the app works on iPhone and iPad" is one ticket, every screen included. If no, they are separate tickets that build side by side. Never group by what happens to be waiting, by which files are touched, or by who asked when. See [orchestrator/README.md](../orchestrator/README.md#how-big-a-ticket-is) for the rest of the rule, including how a follow-up joins a ticket that is still open.

### Why only the owner

On a public repository anyone can open an issue, and an issue form applies its label for them. The text of the issue becomes the builder's task. So the label is not enough: the author must be on the list. Add more people with `--authors login,login` or `ACHENTIC_ISSUE_AUTHORS`.

### Settings

| Variable | Default | Meaning |
|---|---|---|
| `ACHENTIC_GITHUB_REPO` | unset | `owner/name`. When set in the agent's `~/.achentic/env`, the scheduled orchestrator job runs the intake first |
| `ACHENTIC_ISSUE_AUTHORS` | the repository owner | Logins whose issues are accepted, comma-separated |
| `ACHENTIC_ISSUE_LABEL` | `agent` | The label to look for |
| `ACHENTIC_GITHUB_TOKEN` | unset | Needed only for a private repository: a fine-grained token with read access to issues. You create it and paste it into the env file |

A public repository needs no token; GitHub allows 60 unauthenticated reads an hour and this uses two.

The issue stays open. Close it yourself when you merge. Nothing writes back to GitHub.

## Tests

```sh
node --test intake/test/issues.test.mjs
```

Against a fake GitHub: owner's issue becomes one ticket, nothing on the second run, a stranger's issue ignored and logged once, pull requests skipped, token sent when given, GitHub down, repository busy.

## What was checked

- All of the above tests.
- The intake against the real GitHub API, read-only, on a public repository with no labelled issues: answered, nothing filed.

Not checked: a real issue turning into a ticket on GitHub. That needs something only you can create: the issue.
