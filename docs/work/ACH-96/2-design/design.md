# ACH-96 design

## Found
- All cards go through `post` in `orchestrator/lib/alerts.mjs`, which knows one address (`config.discordUrl`).
- Every check already knows the project folder (`app.name`) of its card. The card's "Project" field is the GitHub name, not the folder.
- Extra watched repositories have no folder, unless they are the same GitHub repository as a project's.
- `matchApp` takes the first folder that prefixes an alert key, so `my-app-down` can be taken for project `my`.
- `run-tickets.sh` removes exactly one setting by name. The queue starts every run through it.

## Shapes considered
1. Look the project up from the card's "Project" field. Rejected: that is not the folder name, and it ties routing to card text.
2. Each project's address in its own folder file. Rejected: the ticket names the settings file.
3. `send(folder, card)`: each check names the folder, one function picks the setting. Chosen.

## Chosen
- `channelFor(config, folder)` returns `{ setting, url }`: the project's setting when it is not empty, else the common one.
- `config.env` carries the settings; `config.discordUrl` stays the common address.
- `seen` keeps its shape, so nothing is posted twice or again.
- Failure lines name the setting and the status or error kind, never the error's own text.
- Longest matching folder wins for alert keys.
- `run-tickets.sh` unsets every name with the prefix.

## Removed or simplified
- The single `unset` line is replaced, not added to. The two-part empty test in `post` becomes `!url`.
- Nothing else could go: every check is still needed and none is duplicated by the change.

## Files
`orchestrator/lib/alerts.mjs`, `orchestrator/alerts.mjs`, `setup/bin/run-tickets.sh`, `orchestrator/test/alerts.test.mjs`, `orchestrator/test/run-tickets.test.mjs`

## Risks
- A card sent to the wrong channel: tested for each kind with two projects.
- Folders differing only in punctuation (`my-app`, `my_app`) share a setting, as the ticket's naming rule says.
- A channel that hangs delays the pass by up to 10 s per card; the other cards still go out.
