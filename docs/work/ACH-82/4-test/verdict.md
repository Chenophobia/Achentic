# Verdict on ACH-82: mission control opens only for somebody who is signed in

**Goal:** nobody opens or steers mission control without being signed in, and it shows only its own machine.

The change does this. I got in only by the ways it means to allow. I found two small things worth a note, and neither blocks the merge.

## What I ran

- **Gates:** `sh scripts/gates.sh` passes, 937 of 937 tests.
- **Project check:** I can't open a browser here, so I read the orchestrator's run. It passed 41 of 41 flows and is newer than the last commit.
- **Real server, real addresses:** the author's tests use made-up socket addresses. I started the real server and called it over this machine's home network address, its Tailscale address and loopback.

| Way in | Page | Reading | Button |
|---|---|---|---|
| Home network | 403 | 403 | 403, nothing filed |
| Home network with the right access word | not tried | 403 | 403 (the sign-in form) |
| Tailscale address | 200 | 200 | 202, filed |
| This machine | 200 | 200 | not tried |
| Public address, valid sign-in (my own test keys) | 200 | 200 | 202 |
| The same valid sign-in sent straight to the port | not tried | 403 | not tried |

- **Attempts to get past it:** all refused.
  - 19 raw requests with forged headers, odd host names, two requests on one connection, or an upgrade request. One of them, a `CONNECT`, was closed without an answer.
  - 14 bad sign-ins: wrong key, team, application or algorithm, run out, doubled, or missing.
- **Old reporter:** 300 reports from the home network were refused and added nothing to the log.
- **Do the tests guard the rules?** I broke 15 rules one at a time in memory. The tests caught 14. The uncaught one, the token's algorithm label, is not a hole, because the signature is checked the same way regardless.
- **Ticket preview:** `scripts/preview.sh` refuses the home network and opens over Tailscale and on this machine.

## What I found

1. **Another VPN can pass for Tailscale (low).** The check accepts any `utun` network card with an address from 100.64 to 100.127 (`mission-control/lib/door.mjs:9`).
   - With a made-up second VPN in that range and no Tailscale, a device on that VPN was let in, and the start line called it "Tailscale".
   - It matters only if such a VPN is installed on this machine. Today only one tunnel card here has such an address, and it also has Tailscale's own IPv6 range.
   - Requiring that IPv6 range on the same card would narrow it. The notes don't mention this case.
2. **The start line can be wrong after a reboot (low).** It is written once. If Tailscale connects later, the log still says "on this machine only" and advises signing in to Tailscale, although the page does open over it.

**Notes against code:** they match. The report's "about 200 lines shorter" is 199. Its gate run was 936 of 937 with only the failure rerun; mine is fully green.

**Code standards:** there are no escape hatches, no new comments and no edits to gate files.

## What I could not check

- A real phone or second computer over Tailscale.
- A real Cloudflare Access sign-in.
- The headers Tailscale's HTTPS forwarder really sends.
- A device on the home network that forges its address.
- The installed service after a release.

The build report lists the same gaps. All servers I started have exited, ports 7310 to 7319 are free, my temporary files are removed, and the repository is unchanged. The sandbox blocks the process list, so I confirmed this by exit events and ports.

CHECK done-check 1: PASS - On the real server every page, reading and button I tried over the home network address answered 403 and no decision was filed.
CHECK done-check 2: PASS - The real Tailscale address and a signed-in public request opened the page and worked a button, and the page flows passed at phone and computer width, though no real phone or real Cloudflare sign-in was used.
CHECK done-check 3: PASS - Forged forwarder, Cloudflare and loopback headers sent straight to the port were refused, and so was a valid sign-in token sent that way.
CHECK done-check 4: PASS - Requests from this machine by name and by number answered 200, and the project's own check passed all 41 flows over loopback.
CHECK done-check 5: PASS - With the tunnel hidden and no public address set, the start named both ways to set up, and only this machine got in.
CHECK done-check 6: PASS - The reporter, its page part, its routes and its tests are gone, the old addresses answer 404 on this machine, and the guide no longer mentions them.
CHECK done-check 7: PASS - The setup guide has a section on turning on both ways and a table for when a sign-in fails, and its log path and service names match the scripts.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ts-ignore or other escape hatch.
CHECK comments: PASS - The diff adds no comment to any JavaScript file.
CHECK subtract: PASS - The reporter, the machines module, their routes, the by-hand count and the Settings section were removed, leaving the code 199 lines shorter outside tests and tools.
CHECK lean: PASS - One new module holds the whole check and reuses the existing loopback rule, and a search found no leftover code or styles from the removed part.
CHECK notes: PASS - The design note and build report match the code and my runs, including the answers per way in and the line count.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: Mission control opens only on the machine itself, over your private Tailscale network, or at a public address after a Cloudflare sign-in; the home network address no longer opens it.
DECIDED: The access word stays as an extra lock on top and no longer lets anybody in by itself.
DECIDED: Mission control shows only the machine it runs on, and the program that reported from other computers is gone.

VERDICT: PASS+NOTES
