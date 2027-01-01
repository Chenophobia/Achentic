# ACH-82 design: one door in front of mission control

## Found
- One request handler in `server.mjs` takes the page, the sign-in and every button, so one check in front of it covers all of them. The second loopback listener reuses that handler.
- A signed-in public address (Cloudflare Access) sends a signed token that can be checked with the team's public keys. Node does that with no dependency.
- The private network (Tailscale) has its own address range on its own tunnel interface, either reached directly or through its HTTPS forwarder on this machine.

## Shapes considered
1. Listen only on chosen addresses. Says nothing about forwarded requests, and fails when the private network starts late.
2. Require the access word for everything. A shared word is not one of the two ways.
3. Ask the Tailscale program about every caller. Depends on finding that program from a background service; if it is missing, the owner is shut out.
4. **Chosen:** `lib/door.mjs` answers one question, may this request in:
   - public: the token's signature, team, application and time all check out;
   - private: the request asks for a name no public web page has, and either both ends of the connection are private-network addresses on the tunnel (while no ordinary network card uses that range), or this machine's Tailscale HTTPS forwarder names a signed-in user;
   - this machine: loopback, nothing forwarded, and a local host name.
   Everything else gets 403. The host name is checked so that a web page cannot point its own name at the machine.
   The access word stays a second lock, not a way in. The private way needs no setting; the public way needs two.

## Removed or simplified
- `reporter.mjs`, `lib/machines.mjs`, `test/machines.test.mjs`, `/api/machines` and its body limit and name rule.
- `byHand` in the headcount and on the page, the "Other machines" section and its session rows, the demo report.

## Files
`mission-control/`: `lib/door.mjs` (new), `server.mjs`, `lib/worker.mjs`, `lib/workforce.mjs`, `lib/origin.mjs`, `public/page.js` (the new look, merged in during the work),
`test/` (new `door.test.mjs`; others lose the machine parts), `README.md`. Also `scripts/preview.mjs`, `tools/verify/flows.mjs`,
`setup/SETUP.md`, `docs/05-unverified.md`.

## Risks
- The owner is shut out by a way that is set up wrong. This machine always gets in, and the log says once why a public sign-in failed.
- A real public token and a real phone over the private network cannot be tried inside the build. Tests use made keys and made interfaces.
