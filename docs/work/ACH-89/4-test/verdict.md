The goal is that mission control opens over the private network exactly when Tailscale confirms it. The change does that in every run I could make. The one thing I couldn't see is a real answer from Tailscale, because its program can't start inside this sandbox.

## What I ran
- **Gates and tests:** `sh scripts/gates.sh quick` was green and private names passed 2 of 2. The covering test files passed 80 of 80.
- **New tests against the code on master:** 6 of 18 in `door.test.mjs` fail there, as the report says.
- **Project check:** I read the orchestrator's run, made after the build commit. 41 flows passed, exit 0.
- **Live run:** I started the real server on `0.0.0.0:7300` and sent requests to this machine's real addresses. A stand-in `tailscale` program on the search path gave the answers, because the real one printed an error sentence and the server moved on to the next place.

| Tailscale's program | This machine | Private network | Home network | HTTPS form | Funnel form |
|---|---|---|---|---|---|
| Connected, takes 2 s to answer | 200 | 200, first request 2.2 s, then 1.3 ms | 403 | 200 | 403 |
| Stopped | 200 | 403 | 403 | 403 | 403 |
| Hangs | 200 | 403 in 2 ms | 403 | 403 | 403 |
| Back again | 200 | 200, after 25.7 s without a restart | 403 | 200 | 403 |
| Reports another address | 200 | 403 | 403 | 200 | 403 |

- **Log:** it had one line when the way closed and one when it opened again. The hang after the stop added no second line.
- **Odd answers:** null, a number, an empty object, no addresses, "Starting", and a program that fails at once all kept the way closed.
- **Address edges:** sources just outside the private range were refused.
- **Load:** 50 first requests at once were all let in by one answer. With an answer held, a decision takes about 2 microseconds.

## What I found
No fault that blocks the merge. Four notes:
1. **Real answer unseen:** before the release, run the three commands in the build report on the machine, outside the sandbox. They should give 200, 200 and 403.
2. **HTTPS address:** it depends on Tailscale being connected with at least one address, not on which address it names. These requests arrive from the machine itself, and the design note says so.
3. **Setup guide:** the problem table in `setup/SETUP.md` could mention that the start and the log now say why the private network is closed.
4. **Formatting:** the new section in `docs/05-unverified.md` has no blank line before its heading.

The design note and build report match the code. The change adds no dependency, setting or escape hatch. A trial merge with today's master showed no conflict.

## What I could not check
- A real answer from Tailscale, the installed service, a phone or second computer, and a real `tailscale serve`. I imitated the HTTPS address by sending its headers.
- The browser flows myself; I read the orchestrator's run instead.
- The full process list, which the sandbox blocks. My server was stopped, nothing listens on ports 7300 to 7309, and my temporary files are gone.

CHECK done-check 1: PASS - On the running server the private network address gave 200 only while the program reported it and said it was connected, though the program was a stand-in.
CHECK done-check 2: PASS - The home network card was refused live in every state, and the test with made-up cards and answers shows both sides and fails without the change.
CHECK done-check 3: PASS - Requests in the form `tailscale serve` sends got 200 while connected and 403 when the program said stopped or hung.
CHECK done-check 4: PASS - With Tailscale stopped or hanging only this way closed, the log said so once, and it opened again after 25.7 seconds without a restart; tests cover not installed and the public address.
CHECK done-check 5: PASS - Only the first private network request waited for the program, later ones took 1 to 4 ms even while it hung, and the measured times are in the report.
CHECK done-check 6: PASS - The diff adds no setting and only one sentence to the setup guide.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ignore directive or other escape hatch.
CHECK comments: PASS - The no-comments gate is green and the diff adds no comment to any JavaScript file.
CHECK subtract: PASS - Code in `door.mjs` that Tailscale's own answer makes unnecessary was removed, and one list of addresses now serves the decision.
CHECK lean: PASS - Nothing in the repository asked Tailscale before, the new file has 20 lines, and I found no leftover or repeated code.
CHECK notes: PASS - The files, 30-second interval, 5-second cut-off, test counts and the 6 failing tests all match what I saw.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`; the changed README row and setup sentence do match the code.

DECIDED: Mission control opens over the private network only while Tailscale itself confirms that this machine is connected.
DECIDED: It asks Tailscale again every 30 seconds, so the way closes or opens by itself within a minute and the log says why it closed.
DECIDED: When Tailscale is missing, disconnected or silent, only the private network closes; the machine itself and the public address keep working.

VERDICT: PASS+NOTES
