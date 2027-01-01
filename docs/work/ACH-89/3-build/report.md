# ACH-89 report

## Changed
Mission control opens over the private network when Tailscale's own program confirms that this machine is connected and names the address. `lib/tailscale.mjs` asks, `lib/door.mjs` decides, the start line and the log say when the way is closed and why. It asks again 30 s after each answer. No new setting; one sentence in the setup guide; the README row says what is asked. The program inside the macOS app is tried first, so that cutting off a hung call stops the program itself.

Removed: code in `door.mjs` that Tailscale's answer makes unnecessary.

## Proof
`sh scripts/gates.sh quick`: `gate: no comments` / `gates: quick ok`. Covering tests 80/80, private names 2/2, `drive.mjs all` 41/41. No gate failed.

Tests in `door.test.mjs` that fail with the earlier `door.mjs` and `server.mjs` (6 of 18 fail), by done-check line:
1. "the private network opens only at an address Tailscale itself reports, ..."
2. "a network card counts for what Tailscale says about its address, ..."
3. "the HTTPS address opens only while Tailscale is connected"
4. "without Tailscale's confirmation only the private network closes, ... within a minute", "the start says which ways are open, ..."; the two tests of Tailscale's program cover the new file
5. "only the first request over the private network waits for Tailscale"
6. No test: the diff adds no setting and one sentence to the setup guide.

## Times
Page over loopback HTTP, 600 requests per way, two rounds, made-up socket addresses and answer. Median ms, before / after:
- this machine 0.18, 0.10 / 0.14, 0.11
- private network 0.13, 0.11 / 0.13, 0.10
- HTTPS address 0.13, 0.11 / 0.12, 0.09

The differences are within the spread between rounds. The first private-network request with an answer that took 100 ms took 101 ms.

## Not verified
- The real program inside the sandbox answers with an error sentence, so the server there reports "Tailscale gives no answer" and this machine gets 200. A real answer, the installed service, a phone and `tailscale serve` were not tried.
- To try the three ways on this machine (expected 200, 200, 403):
```
ACHENTIC_MC_HOST=0.0.0.0 ACHENTIC_MC_PORT=7300 node mission-control/server.mjs
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:7300/
curl -s -o /dev/null -w '%{http_code}\n' http://$(tailscale ip -4):7300/
curl -s -o /dev/null -w '%{http_code}\n' http://$(ipconfig getifaddr en0):7300/
```
The server's second line should name the private network. Stop it with Ctrl-C.
