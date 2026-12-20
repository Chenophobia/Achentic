# An open mission control tab picks up an update by itself

Depends on: ACH-19

## Goal
A tab that was opened before mission control was updated shows the new page without the person doing anything. On 2026-12-20 Yao saw "new" on two ideas and none of the day's changes, although the server had served the new page for hours: the open tab was still running the page it had loaded the night before. The page only fetches data, it never fetches itself again.

## Done-check (must be able to pass or fail)
1. The server knows its build: a short hash of the bytes of `mission-control/public/index.html` as it serves them, together with the time the server started. Every answer of the route the page already polls for its data carries it as `build`, and the page knows the build it was loaded with.
2. When a poll brings a `build` that differs from the page's own, the page reloads itself. After the reload the same project is chosen (the address keeps its `#<project>`), and the ticket panel that was open is open again.
3. It does not reload under the person's hands. While a note field holds text that was not sent, or a confirmation is open, a thin bar at the top says "Mission control was updated" with a Reload button, and the page reloads by itself as soon as the text is sent or cleared and the confirmation is closed.
4. It never reloads more than once a minute, so a server that restarts in a loop cannot make the page flicker. While the server does not answer, nothing new happens: the page stays as it is and tries again as it does today.
5. A reload caused by an update never asks for the access word again when one was already given in this browser.
6. The page is still served with `cache-control: no-store`.
7. At 1440, 1100 and 390 px the bar covers none of the top bar's buttons.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The project's own check after the build, with two new flows: (a) the page is open on one project with a ticket's panel open, the server's build changes, and within two polls the page has reloaded, shows the same project and the same panel, and its own build is the new one; (b) the same with text typed into a note field: the bar shows, no reload happens, and after the text is cleared the page reloads. The made-up server gets a way to change its build without a restart, for the flows only.
- In the report: anything that was only reasoned about.

## Known
- launchd restarts mission control after each publish, so the start time alone would already change the build. The hash is there for a server that is restarted with an unchanged page: say in the report which of the two you compare, and why a restart without any change should or should not reload the tab.
- Do not add a service worker or any caching.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-23`. Do not push.
