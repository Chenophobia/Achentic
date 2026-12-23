# Helpers

A helper is a personality you can ask about your tickets. Each one is a text file in [agents/](agents). Anthropic runs it, paid from API credit and not from the Max plan. A helper reads and answers; it cannot change, merge or post anything, and nothing here writes to Discord.

"Helper" is the word for these everywhere, because "agent" already means a builder or a verifier.

## Ask one

```sh
node orchestrator/helpers.mjs list                                      # who there is, when each speaks, when it last answered
node orchestrator/helpers.mjs ask teacher "What does the arena do?"
node orchestrator/helpers.mjs ask troubleshooter "Why?" --ticket Achentic:ACH-49
node orchestrator/helpers.mjs sync                                      # send every changed file now instead of at the next question
```

`--ticket <app>:<id>` adds that ticket's text, latest finding and history. Setting it up, once: [setup/SETUP.md](../setup/SETUP.md#helpers).

Three speak by themselves: the Reporter after merges, the Troubleshooter when a ticket stays stuck, the Owner's Eye when a ticket is filed. The Discord watcher (`orchestrator/alerts.mjs`) notices these events and starts the helpers beside itself, so a slow helper never delays an alert. Its first pass only remembers what is there, and tickets that a project added later already holds do not wake the Owner's Eye. One of them that is stuck, or a merge of that project since the watcher started, still wakes.

## Add or change a personality

Copy a file in `agents/`, change it, done. The next question sends it to your account. The file name is the name you ask by.

| Line in the file | Meaning |
|---|---|
| `name`, `description`, `model` | Needed. Without one of them the file is refused, and `list` says so. A value with `: ` in it, or starting with a backtick or a similar sign, needs quotes, or the file is refused too |
| `metadata: {wakes: ask}` | When it speaks: `ask`, `merged`, `blocked` or `filed`. Without the line, only when asked |
| `web_search`, `web_fetch` | `enabled: true` on either gives it the open network ([web.yaml](environments/web.yaml)). Otherwise it reaches only GitHub ([closed.yaml](environments/closed.yaml)) |
| Everything below the second `---` | Its personality and its task |

[briefing.md](briefing.md) opens every message to every helper. It asks for the last line, `HEADLINE:`, which is saved apart from the text.

## Read the answers elsewhere

Mission control answers these, under the same access word as its other addresses:

| Address | Gives |
|---|---|
| `GET /api/recent` | The ten tickets finished last: `project`, `id`, `title`, `sentence`, `at`, and `version` and `url` when there are any. Needs no key |
| `GET /api/helpers` | Every helper: `name`, `title`, `description`, `wakes`, and its latest `headline`, `answer`, `answeredAt`, `costUsd`, and `failed` with the reason when it failed |
| `GET /api/helpers/<name>` | The same for one, and `answers`: its last twenty, newest first |
| `POST /api/helpers/<name>/ask` | Send `{"question": "...", "ticket": "<app>:<id>"}` as JSON; `ticket` can be left out. Answers `202` at once; the answer appears at the address above. `409` says why nothing can start now |

## What is sent, and what is kept

Sent to Anthropic: the helper's file, and one message with the briefing, the question, and the facts of every ticket in every project (title, status, tries, cost), the ten finished last, the addresses of public repositories, and for one ticket its text, finding and history. At most 60,000 characters.

Taken out first and replaced by `[removed]`, also when written percent-encoded (`%2F`) or with JSON slashes (`\/`):

- **everything in your settings**: `~/.achentic/env`, `helpers.env`, and the `monitoring.json`, `live.json`, `orchestrator.json` and `preview.json` in each folder under `~/.achentic/`. Every value of every setting, whatever its name, and its pieces: each entry of a comma list; every word of it (cut at spaces and quotes, and, when the word is not an address, also at punctuation such as `/ = : , & @`, so a token in a command and both halves of `owner/name` count); and of an address (`something://…`, `name@host`, `host.tld/…`) the user part, the password, the host with and without its port, the path, each part of the path (also split at `:`, `;` and `=`), each query value and the fragment. Each from six characters up and not only digits, wherever it stands. A project's name and whole words of it are not taken out: the name of its folder, of its repository, and `name` in its `live.json`
- shorter or numeric values from three characters up, as words of their own, when the setting's name ends in token, secret, password, key, dsn, hook, org, project or statusPage
- home folder paths, also as `~name/…`, without their leading slash (`Users/…`, `home/…`) and with spaces in them when a `/` follows, and e-mail addresses
- webhooks: any `http` address with `hook` in it, and without the `http` a `…/api/webhooks/…` (also `/api/v10/`) or `hooks.<domain>/…` address
- addresses and names in the home network or the tailnet, the tailnet's own name, and the usual router names such as `fritz.box`
- this machine's name and every name you list in `~/.achentic/env`, as `ACHENTIC_PRIVATE_NAMES="studio,nas"`, also inside a file name or another word. A name under four characters is taken out only as a word of its own
- the bare name of another machine that also appears somewhere as `<machine>.<tailnet>.ts.net`, or as `<machine>.local` with a hyphen or a digit in it, from four characters up, as a word (`_` and `-` end a word)

This takes out more than secrets. With the usual settings, the gate and check commands and the words in their paths (such as `scripts` and `verify`, also inside longer words), a project's base branch, `127.0.0.1` and a model named in `~/.achentic/env` read `[removed]` too.

**What passes:**

- a value or piece under six characters or only digits (such as `ACHENTIC_PARALLEL=2`), except under the setting names above
- only part of a piece: a token cut short or broken over two lines, or written in base64 or any form not named above
- Windows paths written with backslashes (`C:\Users\kim\work`), whole
- the end of a home path: after a space when no `/` follows (`/Users/<you>/My Documents` becomes `[removed] Documents`), in a folder name with more than six spaces or apostrophes, or from a comma or bracket on
- another person's home path written in other capitals
- a settings value written as quoted parts stuck to other text (`"abc"def`), joined into one word as a shell would read it
- your account name on its own, as in an `ls -l` line
- a home network name with another ending, such as `router.home`
- a machine name that is not listed and never appears with such an ending, and a person's name in a ticket
- anything private that stands in no setting and has none of the shapes above

Kept by Anthropic: each question and answer, in your account until you delete it there. Opus 5.6 needs 30 days of data retention.

Kept here, in `~/.achentic/helpers/`: `answers/<name>.jsonl`, `spend.json` (cents per day), `helpers.log`, and `ant`'s lock file under `apply/`.

## Limits

- One answer costs at most about $1; the request that crosses the budget still completes. One day costs at most about $3, or `ACHENTIC_HELPERS_DAILY_USD`, set in `~/.achentic/env` or in the terminal, which wins. With less than $0.10 left nothing starts until the next day.
- One helper runs at a time; the next one waits. After ten minutes a run counts as failed and as its full budget. A failed run is never repeated by itself.
- The key is only in `~/.achentic/helpers.env` and is given only to `ant`. Never put it in `~/.achentic/env` and never run `ant auth login` on the machine that builds: both could move ticket builds from the Max plan to paid API use.
- Without the key file, `ask` says so, and events are skipped and not made up for.
