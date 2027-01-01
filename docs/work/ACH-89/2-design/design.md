# ACH-89 design: Tailscale confirms the private network

## Found
- Who gets in is decided in `mission-control/lib/door.mjs`, tests in `door.test.mjs`; `server.mjs` calls `admits` and prints `words`.
- `tailscale status --json` gives the state and this machine's addresses. Locked down, the program here prints a sentence instead of data and exits 0, so unreadable output must count as no answer.

## Shapes considered
1. Ask on every request: always fresh, but every request waits. Rejected (done-check 5).
2. Ask again when a request finds the answer old: the first request after Tailscale returns is refused, and the log moves only with traffic.
3. **Chosen.** The first need asks; after that a timer asks again 30 s after each answer. The door is the only owner of the answer, requests read it, and calls never overlap.

## Shape
- `lib/tailscale.mjs`: `askTailscale()` runs the program from the usual places and returns its parsed answer, `undefined` when none is installed, or throws.
- `door.mjs` turns that into `{ addresses, why }`; `why` is set exactly when the private network is closed: not installed, not connected, no answer.
- Straight: source on the private network, destination one of `addresses`, and every private-range address on any card is one of `addresses` (the setup guide already says so for a home network in that range).
- HTTPS address: the forwarder's conditions, and `addresses` not empty.
- Start line says `why`; later the log gets one line when the way closes and one when it opens again.
- `words()` becomes async; `server.mjs` awaits it.

## Removed or simplified
- Code in `door.mjs` that Tailscale's answer makes unnecessary goes first: one list of addresses is enough.

## Files
`mission-control/lib/{door,tailscale}.mjs`, `server.mjs`, `test/{door,origin}.test.mjs`, one sentence each in `mission-control/README.md` and `setup/SETUP.md`, `docs/05-unverified.md`.

## Risks
- An answer can be up to 30 s old. A request must still arrive at an address the machine holds at that moment.
- A hung program delays only the first request, and is cut off after 5 s.
- The real program cannot answer inside the sandbox; the command for the real ways in goes in the report.
