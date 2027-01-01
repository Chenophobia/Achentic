# ACH-82 build report
## What changed and why
Mission control now checks every request itself (`lib/door.mjs`, one call in `server.mjs`). It opens from this machine, over the
private network, and at the public address with a verified Cloudflare Access sign-in. Everything else gets a 403, so the buttons
later tickets add sit behind it. `setup/SETUP.md` says how to set up both ways and what to do when a sign-in fails.
ACH-78, ACH-77, ACH-76, ACH-81 and ACH-86 were merged in on the way; the removal was redone where they touched it. The later
rejections were such conflicts. Agent numbers, the notes folder, the queue and this ticket's check all work together.
## Removed or simplified
`reporter.mjs`, `lib/machines.mjs`, its tests and routes, `byHand`, and the "Other machines" section of Settings. Outside tests
and the README, the code ends about 200 lines shorter.
## Proof
Done-check lines, each a test in `door.test.mjs` unless said (with the check taken out of the server, the refusal tests fail):
1 "over the home network nothing is read and no button works"; 2 the private-network and public-address tests;
3 "only claims a way in" and "a home network that uses the private network's addresses"; 4 "this machine's own programs";
5 "neither way set up"; 6 the old-reporter test, `look.test.mjs` and the `pages` flows; 7 the "Signing in" section.

Same three requests over each way, made-up home and addresses (`GET /`, `GET /api/overview`, `POST` a decision):

| Way | Answers |
|---|---|
| This machine; private network straight and over HTTPS; public address signed in | 200 200 202 |
| Public address without sign-in; home network; home network claiming the HTTPS forwarder | 403 403 403 |

Screen: `.verify-evidence/before/` and `after/` hold Settings on computer and phone; "2 by hand on verify-pc" is gone.
After the last merge: the covering tests 516 of 516, `drive.mjs all` 41 of 41. The queue's buttons are in the refusal test.
## Gate failures
- `sh scripts/gates.sh` (before the last merges): 936 of 937. A made-up Tailscale host name in my test read as a real one to
  `private-names.test.mjs`. The test now builds it from parts. Only what failed was rerun: 13 of 13.
- A second agent tried to get past the check. The two things worth closing are closed, each with a test seen failing first.
- One assertion looked for `workers.json`, which never exists, so it could not fail. It now looks at `workers/limits.json`
  and fails with the check removed.
## Not verified
The full gates after the last merge; a real phone or second computer over Tailscale; a real Cloudflare Access sign-in; the headers
Tailscale's forwarder really sends; a web page in a real browser trying to get in; a hostile device forging addresses; the
installed service after a release.
## For the owner, at the next release
A public address needs `ACHENTIC_MC_ACCESS_TEAM` and `ACHENTIC_MC_ACCESS_AUD` in `~/.achentic/env`, or it refuses. A phone must
come over Tailscale or that address; the home network address no longer opens. No gate, CI or `CLAUDE.md` change is needed.
