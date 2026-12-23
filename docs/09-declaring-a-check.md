# Declaring a check

After a build passes the gates, the orchestrator runs the project's own check: the one command that drives the real thing and sees whether it still behaves. A web app is clicked through in a browser; a command-line tool has its commands run and their output compared; a game has its screen compared with a kept picture. A project that declares nothing is built exactly as before — nothing extra runs, and nothing is logged about a check.

## How the command is found

The check is one command, resolved in this fixed order the first time one is found:

1. The setting `ACHENTIC_CHECK`, remembered for the project in `orchestrator.json` the same way the base branch and the gates are. `ACHENTIC_CHECK=off` means there is no check, and that too is remembered.
2. Else `sh scripts/check.sh`, when the project has that file.
3. Else `node tools/verify/drive.mjs all`, when the project has that file.
4. Else there is no check.

This is the same shape as the gates and the published branch: a setting, a fallback to the project's own files, and a way to turn it off that sticks.

## When it runs and what a failure does

The check runs after the gates of every build, again before a merge when the base has moved, and after a merge on the machine, from the root of the ticket's checkout. It runs outside the sandbox, because a command cannot open a browser or a window inside it. It runs with the same time limit as the gates, and with `PORT` set so tickets built side by side do not fight over a port.

A check that exits with something other than 0, or runs out of time, sends the ticket back to the builder with the failing lines of its output, exactly as a failed gate does. A check that fails after a merge on the machine undoes the merge.

In sandbox mode the builder cannot open a browser itself, so it can ask for this same check while it works, up to six times a try, by writing a file at `.verify-evidence/check-request`; the orchestrator's prompt tells it how.

The output is kept with the ticket as `docs/work/<ID>/4-test/check.txt` and written to `.verify-evidence/orchestrator-check.txt` for the builder and the verifier to read.

## Rules a check must keep

- It must leave no process behind. Whatever it starts, it stops.
- It must need no network. It talks only to the thing it is checking, on localhost.
- It must never play sound.

## Three worked examples

### A web app

Click through the running app in a headless browser and assert on what the page shows. The existing worked example is [`examples/tiny-notes/tools/verify/drive.mjs`](../examples/tiny-notes/tools/verify/drive.mjs): it starts the app, opens it over the DevTools protocol in a muted headless Chrome, drives real clicks and keypresses, reads the DOM back, and exits non-zero when a flow does not hold. A project that keeps a file at `tools/verify/drive.mjs` needs no setting at all — it is found by the third rule above. A check measures inside the page and returns numbers, text, booleans or plain lists and objects of those; the page helper (`tools/verify/lib/cdp.mjs`) refuses the page's own objects — an element, a rectangle, a Map, a Set, a computed style — at any depth, rather than let them arrive silently empty.

### A command-line tool

Run the tool's commands and compare what they print against a kept fixture. A `scripts/check.sh` that exits non-zero on any mismatch:

```sh
#!/bin/sh
set -eu
got="$(mktemp)"
trap 'rm -f "$got"' EXIT

node ./bin/todo.mjs add "buy milk" > "$got"
node ./bin/todo.mjs list >> "$got"
node ./bin/todo.mjs done 1 >> "$got"
node ./bin/todo.mjs list >> "$got"

diff -u test/fixtures/cli-session.txt "$got"
```

`diff` returns non-zero when the output has drifted from the fixture, which sends the ticket back. When the tool's output changes on purpose, the fixture is updated in the same ticket.

### A game or other windowed program

Start it, take a picture of the screen, and compare it with a kept reference image, allowing a small tolerance. A `scripts/check.sh` sketch:

```sh
#!/bin/sh
set -eu
shot="$(mktemp -t check).png"
trap 'kill "$pid" 2>/dev/null || true; rm -f "$shot"' EXIT

./build/game --headless --scene=title &
pid=$!
sleep 2

# A screenshot utility appropriate to the program: a platform capture tool,
# or the engine's own headless frame-dump into a file.
node tools/capture-frame.mjs --out "$shot"

# Compare against the kept reference; exit non-zero past a small tolerance.
node tools/compare-images.mjs test/reference/title.png "$shot" --tolerance 0.02
```

The `trap` line is what keeps the rule above: the program is killed and the temporary picture removed however the script exits. The reference image is kept in the repository and updated in the ticket that changes how the screen should look.
