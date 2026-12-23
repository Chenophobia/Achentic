# ACH-49 build report
## What changed and why
- `helpers/`: the eleven personalities, briefing and two environments, taken from the ticket text; nothing needed correcting.
- `orchestrator/helpers.mjs` (list, ask, sync, wake), `lib/helpers.mjs` (files, key, money, session), `lib/helper-message.mjs` (facts, scrubbing). `lib/alerts.mjs` starts the helpers as a detached process, so alerts never wait.
- Mission control: `/api/recent`, `/api/helpers`, `/api/helpers/<name>`, POST ask; the page is unchanged. The key file is on the builder's list of secrets.
- After the first review: the lock is taken in one step that carries the process number (`lib/state.mjs`, `errand` kept), tested with separate processes. The daily limit is read from `~/.achentic/env`, a new project's old tickets wake nobody, more private strings are removed (exceptions named in `helpers/README.md`), and a `null` body gets a plain answer.
- After the verifier: a webhook's token was sent when the settings held a webhook on the same host, because rules ran one after another. Each rule now reads the same text and the union is cut, then once more. A Slack address without `https://` is now removed, a capitalised file name can be asked by, and a model line without an id is refused.
- After the second verdict: the owner's webhook token in a path-only log line, and this machine's name inside a file name, were sent. A table test writes each private thing seven ways; it failed 50 times and passes now. Settings `org`, `project` and `statusPage` are removed too, one long word no longer takes 43 s, and the setup section sits where it belongs. Saved answers hide only the key; what is sent also hides settings values, so a model name set in `~/.achentic/env` is sent as `[removed]`.
## Removed or simplified
Two `gh pr list` calls are one `mergedPulls`; `around()`, a second `escaped()`, two copies of the page-request check, an unused `helpersDir` option and `hold()`'s catch for half-made locks are gone.
## How it was proved (stand-in for `ant`)
- `sh scripts/gates.sh`: 584 pass, `gates: ok`, no gate failures. Project check, requested after the last fix: `drive: 52 flow(s) passed`.
- The leak, reproduced with the real `ask`: before, `https://[removed]/api/webhooks/5/ZZZZtoken`; after, `[removed]`. The new tests failed before the fix.
- The second verdict's lines through the real `ask`: before, `POST /api/webhooks/777/OWNHOOKTOKEN 404`; after, `POST [removed] 404`. `GET /api/users/42` stays.
- Lock and money, unchanged since the earlier try: 160 `ask` processes, two, three and six at once: 0 overlaps, 0 failures, `spend.json` equal to the answers. $0.60 left, $0.30 a run, ten at once: the day ended at $3.00 in 5 terminal rounds and 3 POST rounds.
- Real commands: limit `0` only in the env file refused `ask` with no `ant` call; a `null` body answered `400 Ask a question.`
- Steps 8, 11, 12, 13, 16 fail with their line disabled, and the lock tests fail 6 of 6 on the old lock: [proof.txt](proof.txt).
## The message for an invented blocked ticket (briefing and blank lines left out)
```text
## Who is asking / The watcher of Achentic wakes you, because a ticket is stuck. Nobody is waiting; the owner reads your answer later. / Why is NOT-1 in notes stuck, and what should be done about it?
## What is known / Private addresses, names and paths were replaced by [removed].
### The ticket this is about: NOT-1 in notes
# Show how many notes there are / In one sentence: You see at a glance how many notes you have. / ## Goal / The number of notes stands above the list.
### Its latest finding / The gates (sh scripts/gates.sh) exited 1: / not ok 3 - the count shows every note / expected 2, got 0 in [removed] / Ask [removed], or look at [removed] / [removed] slept, so ssh [removed] and [removed] were tried: [removed]
### Its history
- 2026-12-22T10:00:00.000Z NOT-1 Show how many notes there are: started
- 2026-12-22T11:00:00.000Z NOT-1 Show how many notes there are: blocked: still failing after 3 attempts
### The ten finished last / - 2026-12-23T12:14:19.000Z notes NOT-0: You can write a note and find it again tomorrow.
### Public repositories, which you can clone / - notes: https://github.com/someone/notes
### Every ticket, the newest first
- notes NOT-2: Search. Status queued, tries 0, cost $0.00, waits for NOT-1
- notes NOT-1: Show how many notes there are. Status blocked, tries 3, cost $4.20
- notes NOT-0: Write a note. Status merged, tries 0, cost $0.00
```
## Not verified, and known limits
- Anthropic's side: `ant` is not installed here, so it never read these files; statuses, stop reasons and costs met a stand-in only. No real `gh repo view`, no watcher under launchd.
- A question accepted while money is left, but used up while it waits, saves no answer: 8 of 10 POSTs above got `202` and never showed one.
- A bare machine name that is not listed and never appears as a `.ts.net` or `.local` name is still sent.
