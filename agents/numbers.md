# The numbers every app reports

Every project reports the same few numbers under the same names, so that one page and one alert fit them all. Add no others without the owner's yes.

## The numbers

| Name | Kind | Labels | What it counts |
| --- | --- | --- | --- |
| `app_info` | gauge, always 1 | `version` | the version that runs |
| `app_memory_bytes` | gauge | none | memory the server uses |
| `app_requests_total` | counter | `part`, `result` | requests answered |
| `app_request_seconds_total` | counter | `part` | time spent on those answers |
| `app_slow_requests_total` | counter | `part` | answers that took longer than one second |
| `app_pages_total` | counter | `page` | pages that people opened in a browser |
| `app_page_seconds_total` | counter | `page` | time until those pages showed their content |
| `app_browser_errors_total` | counter | `page` | faults in the browser that the code did not catch |

- `part` and `page` come from a short fixed list in the code, at most 15 each, such as `login` or `study`. Anything else counts as `other`. Each word starts with a letter and has up to 32 ASCII letters, digits, underscores or hyphens.
- `result` is `ok`, `refused` (4xx) or `failed` (5xx).
- `version` is a version number or a Git commit hash, which the hub sends without its optional `sha-` prefix.
- Counts live in memory and start at 0 with the app. Every line is there with 0 before its first use.
- On the local metrics endpoint, include the unlabelled `process_start_time_seconds` gauge with the Unix time in seconds when those counters started. Keep it fixed until the counters reset. The hub uses it to distinguish app runs and keeps it out of Grafana.
- Without a start time, the hub cannot detect a same-version restart when every counter is at least as high as before. Send `process_start_time_seconds` so it can.
- A page counts on a full load, not on a move inside the app.

Whether the app is up is not reported by the app. Grafana looks from outside.

## How an app reports them

- With the setting `METRICS_PORT`, the server answers `GET /metrics` on that port in the Prometheus text format. Without it, nothing listens. The app's normal address never shows the numbers, and the port is open to the machine only, never to the internet.
- The app sends nothing and holds no key. Achentic reads the numbers once a minute and sends them on.
- Achentic reads its own numbers directly without `METRICS_PORT`.
- The browser tells its own server about pages and faults, with fixed words and a time only. The server takes them from a signed-in person, or in an app without sign-in from its own pages with a limit on how many. It refuses everything else. When a message fails, nobody notices.
- No package is needed for this.

## What never goes in

Names, addresses, amounts of money, texts, search words, error messages, ids of people or things, and any address with a value in it. A count that would tell what one person did or owns does not belong here.

## Which numbers count for which project

| Project | Reports |
| --- | --- |
| Server and pages | all |
| Server without pages | the first five |
| Pages without a server | none, only the checks from outside |
| A program without an address | none |

## In Grafana

- **Checks.** Two for each app with an address. One asks every two minutes and has the app's plain name, such as "Words app". One opens the first page in a browser every hour and has the same name with ", screens" behind it.
- **Page.** One page, "Live apps", with a choice of project. A new project appears there by itself. What a project does not report shows "Not reported".
- **Alert.** One for all projects, "App is down", when no check has reached an app for five minutes. Errors raise no alert here, because the error tracker turns each new one into a ticket.

## Proof in the project's tests

One test reads `/metrics` and compares names and labels with the list above. One sends made-up words from a browser and sees that no count changes.
