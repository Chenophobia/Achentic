# ACH-49 build report
## What changed and why
- `helpers/`: the eleven personalities, briefing and two environments, generated from the ticket text; nothing in them needed correcting.
- `orchestrator/helpers.mjs` (list, ask, sync, wake), `lib/helpers.mjs` (files, key, money, session), `lib/helper-message.mjs` (facts, scrubbing).
- `lib/alerts.mjs` raises merged, blocked and filed events and starts the helpers as a detached process, so alerts never wait.
- Mission control: `/api/recent`, `/api/helpers`, `/api/helpers/<name>`, POST ask; the page is unchanged. Key file added to the builder's secrets.
- Choices: web network only when a file switches a web tool on. `seen.wokeSince` keeps an installed watcher from reporting old merges as new.
- Saved answers hide only the key; what is sent also hides every settings value, so a model name set in `~/.achentic/env` is sent as `[removed]`.
## Removed or simplified
The two `gh pr list --state merged` calls are one `mergedPulls`. `run()`, `openState()`, `tickets()` and the alerts' plain sentence are reused.
## How it was proved
`sh scripts/gates.sh`: 507 pass, `gates: ok`. Project check: 50 flows passed. Steps 8, 11, 12, 13, 16 fail with their line disabled: [proof.txt](proof.txt).
Gate failures: none in my runs after the build.
## The message for an invented blocked ticket
```text
[helpers/briefing.md, word for word]
## Who is asking
The watcher of Achentic wakes you, because a ticket is stuck. Nobody is waiting; the owner reads your answer later.
Why is NOT-1 in notes stuck, and what should be done about it?
## What is known
Private addresses, names and paths were replaced by [removed].
### The ticket this is about: NOT-1 in notes
# Show how many notes there are / In one sentence: You see at a glance how many notes you have. / ## Goal / The number of notes stands above the list.
### Its latest finding
The gates (sh scripts/gates.sh) exited 1: / not ok 3 - the count shows every note / expected 2, got 0 in [removed] / Ask [removed], or look at [removed]
### Its history
- 2026-12-22T10:00:00.000Z NOT-1 Show how many notes there are: started
- 2026-12-22T11:00:00.000Z NOT-1 Show how many notes there are: blocked: still failing after 3 attempts
### The ten finished last
- 2026-12-23T08:03:17.000Z notes NOT-0: You can write a note and find it again tomorrow.
### Public repositories, which you can clone
- notes: https://github.com/someone/notes
### Every ticket, the newest first
- notes NOT-2: Search. Status queued, tries 0, cost $0.00, waits for NOT-1
- notes NOT-1: Show how many notes there are. Status blocked, tries 3, cost $4.20
- notes NOT-0: Write a note. Status merged, tries 0, cost $0.00
```
## Not verified
- Anthropic's side. `ant` is not installed here, so it never read these files; statuses, stop reasons and costs met a stand-in only.
- Real `gh repo view`, a `doctor.sh` run, the watcher under launchd. Scrubbing is by patterns.
- A question accepted while money is left, but used up while it waits its turn, saves no answer.
