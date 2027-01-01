# Verdict on ACH-82: mission control opens only for somebody who is signed in

**Goal:** nobody can open or steer mission control without being signed in, and it shows only the machine it runs on.

The change does this. I could not get in from the home network in any way I tried. The three intended ways open the page; Cloudflare was tested with my own keys only. I found four small things, and none blocks the merge.

## What I ran

All of this is on `d94cf00`, which already contains all of master.

- **Gates:** `sh scripts/gates.sh` exits 0, with 1005 of 1005 tests passing. The build report had left the full gates after the last merge open, and this closes that.
- **Project's own check:** I read the orchestrator's run on this commit. It passed 41 of 41 flows and exited 0. I also looked at its phone picture of Settings.
- **Live requests:** I ran the repository's server module on made-up data, listening on every address. The requests went over this machine's real home network card, its real Tailscale address and loopback, with no addresses faked.

| Way in | Readings (16 addresses) | Pressing Pause on the queue |
|---|---|---|
| Home network | all 403 | 403, nothing saved |
| Real Tailscale address | 14 open, 2 are 404 because they don't exist | 200, saved |
| This machine | the same 14 and 2 | 200, saved |

**Attempts to break it:**

| Attempt | Result |
|---|---|
| Home network with 7 kinds of forged headers | all 403 |
| Home network with a correctly signed sign-in token | 403 |
| Home network with odd requests: no host name, full address in the request line, three requests on one connection, upgrade | all 403; `CONNECT` was closed without an answer |
| This machine or Tailscale, asked for under a foreign name such as `evil.example` | 403 |
| Another site's page pressing a button on this machine | 403 |
| 8 bad tokens: run out, no valid end time, wrong application, no application, wrong team, unsigned, unknown key, sent twice | all 403 |
| Valid token through a tunnel on this machine | 200 |
| 200 old reports of 350 KB each from the home network | all 403, no log lines, server still answering |

- **Do the tests guard it?** In a throwaway copy I took the check out of the server, and 6 of the 11 door tests failed, as the report says.
- **Achentic's own programs:** previews, the development copy's health check and the update script all use loopback by default or only need the port to answer. The service script passes the two new settings on to the server.

## What I found

1. **A leftover in the README, already named in the last verdict.** `mission-control/README.md:242` still says `workforce.test.mjs` covers "by-hand sessions kept apart". This change removed that test, so those words should go.
2. **The access word as a bearer token has no sender left in this repository.** `bearer()` at `mission-control/server.mjs:70` came in with the reporter, and now only tests use it. It is still the simplest way for an outside program to read `/api/recent` when a word is set, but the README no longer says how to send it. Either add one line there or remove the function.
3. **Another VPN can pass for Tailscale (low risk).** A tunnel card with an address from 100.64 to 100.127 is accepted, whoever made it. I confirmed this by calling the check directly. It matters only if such a VPN is installed here, and neither the guide nor the notes mention it.
4. **Wording in the build report.** Its last section still has a sentence that compares with before. The ticket asked for only what is better now.

**Notes against code:** they match. Outside tests and the README the code is about 200 lines shorter, as the report says. No gate, CI or `CLAUDE.md` file was changed.

## What I could not check

- **Real devices and services:** a phone or second computer over Tailscale, a real Cloudflare sign-in, the headers Tailscale's forwarder really sends, and the installed service after a release.
- **The start commands by hand.** `scripts/preview.sh` and `server.mjs` needed an approval I did not have, so I loaded the same server module directly. A passing test does start `server.mjs` and reads its start line.
- **The before and after pictures** the report names. Those folders are not in this checkout.

My servers are stopped, ports 7360 to 7369 are free, my temporary files are removed and the repository is unchanged. The sandbox blocks the process list, so I confirmed this by the ports.

CHECK done-check 1: PASS - Over the real home network card all 16 pages and readings and the queue button answered 403 and nothing was saved, and the tests cover the other buttons.
CHECK done-check 2: PASS - The real Tailscale address opened the page and worked a button, and a correctly signed token opened it through a local tunnel, but no real phone or real Cloudflare sign-in was used.
CHECK done-check 3: PASS - Forged forwarder, Cloudflare and local headers sent straight to the port were refused, and so was a valid sign-in token that came from the home network.
CHECK done-check 4: PASS - Requests from this machine answered 200 and a button worked, and Achentic's own callers use loopback by default or only need the port to answer.
CHECK done-check 5: PASS - With neither way set up the start text names both ways and the guide to follow, and the tests show that only this machine gets in.
CHECK done-check 6: PASS - The reporter, its page part, its routes and its tests are gone and the guide's section on them is removed, with four leftover words about by-hand sessions in the README's list of test files.
CHECK done-check 7: PASS - The setup guide explains how to turn on both ways and has a table for when a sign-in fails, and its reasons match what the server logged in my runs.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ts-ignore or other escape hatch.
CHECK comments: PASS - The gate's comment check passes and a search of the diff found no comment added to any JavaScript file.
CHECK subtract: PASS - The reporter, the machines module, their routes, the by-hand count and the Settings section were removed, leaving the code about 200 lines shorter outside tests and the README.
CHECK lean: PASS - One new module holds the whole check and reuses the existing loopback rule, and the bearer form of the access word can still serve outside programs, though only tests use it today.
CHECK notes: PASS - The design note and the build report match the code, the line count and what happens when the check is taken out.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: Mission control opens in three ways only: on the machine itself, over your private Tailscale network, or at a public address after a Cloudflare sign-in.
DECIDED: The access word is an extra lock on top and lets nobody in by itself.
DECIDED: Mission control shows only the machine it runs on, and the program that reported from other computers is gone.

VERDICT: PASS+NOTES
