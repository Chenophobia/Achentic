# Uptime check (Uptime Kuma)

Answers one question every minute: is each app up? [`orchestrator/alerts.mjs`](../../orchestrator/README.md#alerts-to-discord) reads its status page and posts an outage, once, to your Discord channel. Uptime Kuma itself posts nothing — its own Discord notification is not set up, so a site going down is not posted twice. It never files a ticket: an app that is down is an operations problem, and an agent editing code will not fix a dead tunnel or a full disk.

It can also watch the watchers: the orchestrator, the live check and the error sensor each ping an address after a run.

## Start it on the Mac mini

Needs Docker (Docker Desktop or OrbStack).

```sh
docker compose -f sensors/uptime-kuma/compose.yml up -d
```

Then open http://localhost:3011. It listens on 3011, not Uptime Kuma's usual 3001, because apps on the Mac mini already use 3001. It listens on the Mac mini only. To reach it from elsewhere, put it behind your Cloudflare Tunnel with Cloudflare Access in front; do not publish it bare.

Data lives in the Docker volume `achentic-uptime_uptime-kuma-data`. The image is pinned to 2.5.12; change the tag in `compose.yml` to update.

## Set it up (in its web page, once)

These steps follow Uptime Kuma's own documentation. I started the container and reached the setup page; I did not click through the rest, because the admin account is yours to create.

1. Choose SQLite. Create the admin account.
2. One monitor per app. Type HTTP(s), the app's health address (for example `https://notes.example.com/api/health`), interval 60 seconds, retries 2. Use the public address so the tunnel is checked too.
3. Optional second monitor per app on the local address (`http://host.docker.internal:<port>/api/health`). Public down and local up means the tunnel; both down means the app.
4. Status page for mission control: Status Pages → New, give it a slug (for example the app's name), add the app's monitors to it, save. Mission control's project page, and `orchestrator/alerts.mjs`, both read this page's public data (state, last 100 checks, uptime) and need no Uptime Kuma account or token. Then add `"uptime": { "url": "http://127.0.0.1:3011", "statusPage": "<slug>" }` to `~/.achentic/<app>/monitoring.json`. Anyone who can reach Uptime Kuma can read a status page, which is why it stays on 127.0.0.1.
5. A monitor of type Push named "live check" with a heartbeat interval of 3900 seconds (it runs every 3600). Copy its push address. A push monitor suits only a job that runs on a timer: runs started by `setup/bin/` happen when there is work, so their silence means nothing.

## Connect the heartbeats

Give the copied push address to the job. In the LaunchAgent file written by the installer, add under `EnvironmentVariables`:

| Job | Variable | Value |
|---|---|---|
| Orchestrator, when it runs on a timer | `ACHENTIC_HEARTBEAT_URL` | Push address of a second push monitor, without the query string |
| Live check | `ACHENTIC_SENSOR_HEARTBEAT_URL` | Push address of "live check", without the query string |

Each run then ends with one request to that address carrying its result (`idle`, `review`, `blocked`, `ok`, `ticket`, …). A run that never happens, or a script that crashes before the end, sends nothing, and Uptime Kuma marks that push monitor down when the interval passes. `orchestrator/alerts.mjs` does not read push monitors (they are not on any status page), so nothing posts that to Discord; if you want a message when a scheduled job stops pinging, add a Discord notification in Uptime Kuma scoped to just the push monitors — it will not double-post a site going down, since no app's own monitor carries that notification.

The push address contains a token. Keep it out of any repository.

## The blind spot

Uptime Kuma runs on the same machine as the apps. If the Mac mini loses power or the house loses internet, it goes down with them and sends nothing.

Cover that with one free check from outside, for example UptimeRobot's free plan, pointed at one public health address. It only ever sends "home is unreachable". That is an account you create; nothing here sets it up.

## What was checked

- `docker compose config` accepts the file.
- The pinned image starts on Apple silicon, reports healthy within 10 seconds, serves its setup page on 127.0.0.1:3001 only, uses about 140 MB of memory idle, and can reach a service on the host through `host.docker.internal`.
- The heartbeat code has a test: correct address and result sent, failure swallowed.

Not checked: monitors, notifications and push monitors inside Uptime Kuma, since they need the admin account.
