# Set up

Every computer needs [Node](https://nodejs.org) 22 or newer, [Git](https://git-scm.com), and at least one of these programs, signed in with your own account: `claude`, `codex` (ChatGPT) or `grok`. Chrome or Edge lets the checker see the screens. On Windows use Git for Windows.

Keys and sign-ins are yours to make and paste. No agent does that.

## The hub

This is the computer that is always on. It also needs the GitHub program `gh`, signed in.

1. Get the code: `git clone https://github.com/Chenophobia/Achentic.git`
2. Put your settings into `~/.achentic/env`, one `NAME=value` a line:

   | Setting | What for |
   |---|---|
   | `ACHENTIC_DISCORD_WEBHOOK_URL` | messages; add `_<REPOSITORY>` for a channel of its own |
   | `ACHENTIC_DISCORD_BOT_TOKEN`, `ACHENTIC_DISCORD_OWNER_ID` | optional Discord bot and the one account that can answer it |
   | `ACHENTIC_MC_ACCESS_TEAM`, `ACHENTIC_MC_ACCESS_AUD` | the public address of mission control, behind Cloudflare Access |
   | `ACHENTIC_PAGE` | that address, for the links in messages |
   | `ACHENTIC_GLITCHTIP_URL`, `ACHENTIC_GLITCHTIP_TOKEN` | errors of the live apps |
   | `ACHENTIC_GRAFANA_SEND_URL` | Grafana's OTLP base URL ending in `/otlp` |
   | `ACHENTIC_GRAFANA_SEND_USER` | Grafana's OTLP instance ID |
   | `ACHENTIC_GRAFANA_SEND_TOKEN` | Grafana's access token with `metrics:write` |
   | `ACHENTIC_PORT` | the port, 4410 if left out |

3. Name a project: `node achentic.mjs project budget --repo you/budget --key BU --name "Budget"`
4. Start it with the computer: `node achentic.mjs at-login hub`, then run the line it prints.

Mission control is at `http://<the hub's Tailscale address>:4410`. Opened on the hub itself it only shows things; decisions need a signed-in device of yours.

### Answer in Discord

1. Make an application with a bot in the Discord Developer Portal. Leave the Interactions Endpoint URL blank and privileged intents off.
2. Install the bot in the server with the `bot` scope. In the channels your webhooks use, give it View Channel, Send Messages, Embed Links and Read Message History. Achentic gets the channel from each webhook, so keep the webhook settings.
3. Turn on Developer Mode in Discord and copy your user ID from your profile. Put it in `ACHENTIC_DISCORD_OWNER_ID` and put the bot's token in `ACHENTIC_DISCORD_BOT_TOKEN` in the hub's env file. Restart the hub.
4. With a test idea, check that the card appears in the right channel and that Yes removes the buttons and shows when you answered. A different account should get a private reply. A test stuck request lets you check Try again and the private Drop it confirmation. Cards sent by a webhook link back to mission control.

## Another computer

1. On that computer get the code.
2. Choose the AI, and say where the hub is: `node achentic.mjs computer --ai codex --name "Windows PC" --hub http://<the hub's Tailscale name>:4410`
3. Start it: `node achentic.mjs at-login helper`
4. Mission control now says that this computer wants to help build. Press Allow. Its log, `~/.achentic/hub/logs/achentic.log`, shows the same code.

There is no key to copy: the computer makes its own and keeps it. To replace it, press Remove in Settings, delete `~/.achentic/hub/private/hub-key.json` there, and start it again.

In Settings choose which AI may build which project. Until you do, only Claude builds.

Claude closes its commands in on macOS and Linux, but not on native Windows. There Achentic refuses to start Claude unless you allow it: `node achentic.mjs computer --ai claude --unboxed`. ChatGPT needs nothing extra.

## Releasing Achentic

Install the version that adds self-release once on the hub and on each existing helper. Update each original Git checkout and restart its login service once. On Windows run `node achentic.mjs at-login helper` again to install the startup script that restarts Achentic if it crashes. On Linux run `node achentic.mjs at-login helper` again and reload the user service with `systemctl --user daemon-reload` before restarting it. Use `hub` in place of `helper` on the hub. Keep the original checkout in place so the login service can always reach the supervisor.

Open Releases in mission control and choose Release under Achentic. The hub tests that commit and opens mission control once in a separate checkout with temporary data. If a test or the trial start fails, the current version keeps running. After the switch, the hub restores the previous version if mission control fails to answer within a minute. Use Go back to return to the previous version yourself.

Helpers finish their current requests before switching to the hub's released version. A helper that has been off checks when it comes back. Settings shows the version last reported by each computer and marks computers that are behind. Release checkouts live under `~/.achentic/hub/versions`. The hub and helpers keep using their existing data directories.

## A project

Achentic runs `npm ci` and `npm run gates` when the project has them. Anything else stands in `~/.achentic/hub/projects.json`:

| Field | Meaning |
|---|---|
| `gates`, `setup` | other commands for the quick checks and for getting the packages |
| `careful` | paths that always get the full lane |
| `ais` | who may build: `claude`, `codex`, `grok` |
| `copy` | the test copy: `command`, `port`, `data`, `production`, `url` |
| `live` | the live app: `url`, `deploy`, `commit`, `backup`. `deploy` and `backup` get the version and the commit added, `commit` prints what is running |
| `live.numbers` | the app's local metrics address, such as `http://127.0.0.1:4800/metrics`. The hub reads it once a minute when all three Grafana settings are present |
| `glitchtip` | `organisation/project` |

The project's repository needs tests that run on pull requests and that GitHub requires before a merge.

Set `METRICS_PORT` on the live app to the port in `live.numbers`. See [the numbers guideline](agents/numbers.md) for what the app reports.

## Ways to ask

- Open this folder in your AI (Claude Code, the Codex tab of ChatGPT, Grok) on any computer that has joined, and say what you want. It runs `node achentic.mjs add budget "what you want"`, and a free computer builds it.
- From anywhere else: push a branch named `request/anything` whose newest commit message is the request.
