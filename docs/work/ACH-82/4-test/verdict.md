# Verdict on ACH-82: mission control opens only for somebody who is signed in

**Goal:** nobody can open or steer mission control without being signed in, and it shows only the machine it runs on.

The change does this. Every way in that should be refused was refused. I found four small things; none blocks the merge.

## What I ran

- **Gates:** `sh scripts/gates.sh` exits 0, with 954 of 954 tests passing. This also covers the merge with ACH-76, which the build report left open. My first run hit my tool's 10-minute limit on a very busy machine while `stop.test.mjs` was still running. That file passes alone, 58 of 58, and the full rerun was clean.
- **Live server:** I ran `scripts/preview.mjs`, which uses the same server and the same check, on every address with made-up data.

| Way in | Result |
|---|---|
| Home network address, 10 pages and readings | all 403 |
| Home network address, 6 button addresses | all 403 |
| Home network, two valid presses (a share, a decision) | 403, nothing saved |
| Home network claiming another way in, 6 kinds of headers | all 403 |
| This machine with a foreign host name, or forwarded or Cloudflare headers, 12 kinds | all 403 |
| This machine, by name and by number | 200; a decision 202, a share 200 |
| This machine, with the headers Tailscale's HTTPS forwarder is expected to send | 200 |
| The old reporter's address, from this machine | 404 |
| 200 old reports from the home network | nothing added to the log |

- **Check called directly, with my own keys:** 13 bad or misplaced sign-in tokens were refused, including changed claims, a doubled token, and a valid token sent from the home network. Odd addresses, such as one just outside the private range or a closed connection, were refused without a crash.
- **Do the tests guard it?** In a throwaway copy I took the check out of the server, and 6 of the 11 door tests failed, as the report says.

## What I found

1. **A leftover in the guide.** `mission-control/README.md:238` still says `workforce.test.mjs` covers "by-hand sessions kept apart". This change removed that test. Those words should go.
2. **The access word as a bearer token has no sender left.** `bearer()` in `mission-control/server.mjs` came in with the reporter, and now only tests use it. It still suits a program that reads `/api/recent`, but the README no longer says how such a program sends the word. Either add one line to the README or remove it.
3. **Another VPN can pass for Tailscale (low).** A `utun` network card with an address from 100.64 to 100.127 is accepted, and the start line calls it Tailscale. This matters only if such a VPN is installed here. The earlier verdict said so too, and the notes still don't mention it.
4. **Wording in the build report.** Its last section has a sentence that compares with before. The ticket asked for only what is better now.

**Notes against code:** they match. The code outside tests and the README is 205 lines shorter, and the report says about 200. No gate file was changed.

## What I could not check

- **The browser check on this commit.** Chrome cannot start here, and `.verify-evidence/` does not exist in this checkout. The saved run (41 of 41) is from before the last merge. The report claims 41 of 41 after it. The orchestrator's own run still has to confirm this.
- **The before and after pictures** the report names, for the same reason.
- **The real Tailscale address.** The sandbox blocked it. The earlier verdict recorded it opening, and `door.mjs` has not changed since.
- **The installed start command.** Starting `server.mjs` by hand on made-up data needed an approval I did not have. A test starts it and reads its start line.
- **Real devices and services:** a phone, a real Cloudflare sign-in, the headers Tailscale's forwarder really sends, and the installed service after a release.

The servers I started are stopped, ports 7330 to 7339 are free, my temporary files are removed, and the repository is unchanged. The sandbox blocks the process list, so I confirmed this by the ports and the finished tasks.

CHECK done-check 1: PASS - On the running server every page, reading and button address I tried over the home network answered 403, and two valid presses saved nothing.
CHECK done-check 2: PASS - Requests with made-up Tailscale addresses and team keys open the page and work a button in the tests, and the forwarder's headers opened it live, but no real phone, Tailscale address or Cloudflare sign-in was used in this run.
CHECK done-check 3: PASS - Requests sent straight to the port with forged forwarder, Cloudflare or local headers were refused, and so was a valid sign-in token that came from the home network.
CHECK done-check 4: PASS - Requests from this machine by name and by number answered 200, and a decision and a share pressed from here were accepted.
CHECK done-check 5: PASS - With neither way set up the start text names both ways and the guide to follow, and the tests show that only this machine gets in.
CHECK done-check 6: PASS - The reporter, its page part, its routes and its tests are gone and the guide's section on them is removed, with four leftover words about by-hand sessions in the README's list of test files.
CHECK done-check 7: PASS - The setup guide explains how to turn on both ways and has a table for when a sign-in fails, and its service names and log path match the scripts.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ts-ignore or other escape hatch.
CHECK comments: PASS - The gate's comment check passes and the diff adds no comment to any JavaScript file.
CHECK subtract: PASS - The reporter, the machines module, their routes, the by-hand count and the Settings section were removed, leaving the code 205 lines shorter outside tests and the README.
CHECK lean: PASS - One new module holds the whole check and reuses the existing loopback rule, and the bearer form of the access word still serves programs that read the finished tickets, though only tests use it today.
CHECK notes: PASS - The design note and the build report match the code, the line count and what happens when the check is taken out.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: Mission control opens in three ways only: on the machine itself, over your private Tailscale network, or at a public address after a Cloudflare sign-in.
DECIDED: The access word is an extra lock on top and lets nobody in by itself.
DECIDED: Mission control shows only the machine it runs on, and the program that reported from other computers is gone.

VERDICT: PASS+NOTES
