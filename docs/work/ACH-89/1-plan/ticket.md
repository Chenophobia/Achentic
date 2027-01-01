# Mission control asks Tailscale itself who is on the private network

## Goal
Mission control opens over the private network exactly when Tailscale itself confirms it, and your phone and computer get in as before.

## Done-check (must be able to pass or fail)
1. Mission control asks Tailscale's own program which addresses this machine has in the private network, and whether it is connected. Only a request that arrives at one of these addresses, from an address of the private network, opens the page this way.
2. Every other network card is refused, whatever its name and its address. A test with made-up cards and a made-up answer of Tailscale shows both sides.
3. The HTTPS address of `tailscale serve` opens the page under the same condition.
4. Tailscale is not installed, not connected, or gives no answer: this way is closed, and the machine itself and the public address go on working. The start and the log say so once, in plain words. When Tailscale is back, the way opens again within a minute without a restart.
5. Asking happens beside the requests: no request waits for Tailscale's program, except the first one after the start. A page opens as fast as before; the measured times stand in the report.
6. The settings and the setup guide stay as they are, except for a sentence that says what is asked. Nothing new has to be set up.

## Proof wanted
- `sh scripts/gates.sh quick` output, green.
- For every line above, the test that fails without the change.
- The same request over each way in against the real program on this machine, where the locked-down environment allows it: this machine, the private network, the home network. Otherwise the command for it stands in the report.

## Known
- The owner asked for this on 1 January 2027, before the sign-in of mission control goes live.
- This repository is public, and a passing verdict becomes the text of the pull request. Read in the code how it is today, and describe it nowhere public: not in the design note, the build report, a commit, the verdict or the pull request. They say only what is better now.
- The rules for who gets in are in one place, with their tests beside it. Keep it that way.
- `tailscale status --json` gives the state and the addresses, without special rights. On macOS the program can also lie inside the app, and the service of mission control has a short search path, so look in the usual places too.
- High effort, because it is about who gets in.

Short name: private network check

In one sentence: Mission control lets in your own devices on the private network because Tailscale itself confirms them.

Change: improved

Effort: high

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.

## Which tests run on the machine

All tests run at GitHub before anything merges. This replaces every line in `CLAUDE.md` and in your instructions that asks for a full round on the machine.

- **Builder:** run `sh scripts/gates.sh quick` and only the test files that cover what you changed. Do not run them all, also not at the end.
- **Both:** always run `node --test orchestrator/test/private-names.test.mjs` as well. It reads every file, takes a few seconds and is not part of the quick checks.
- **Judge:** where your instructions say `sh scripts/gates.sh`, run `sh scripts/gates.sh quick`, then only the test files that cover the change. When you find a fault, finish looking before you answer, and name every fault you know in one verdict. Style, wording and small repetitions are notes. A full round that was not run on the machine is not a fault of the ticket.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-89`. Do not push.
