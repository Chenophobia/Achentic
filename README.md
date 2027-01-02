# Achentic

You say what you want changed in one of your apps. An agent builds it, another one checks it when it matters, GitHub runs the tests, and it goes in. Nothing goes live until you say "release".

It works with Claude, ChatGPT and Grok, on macOS, Windows and Linux, on several computers at once. One computer that is always on, the hub, keeps the list, merges, and hosts the apps.

## How a request goes

1. You say it, in your own words. It gets a number, and a free computer takes it.
2. An agent builds it in a folder of its own and runs the tests that cover it.
3. Plain code runs the project's quick checks and searches the change for keys and unsafe code.
4. Plain code picks the lane:
   - **Fast**: up to 100 lines, no new package, and nothing to do with sign-in, permissions, keys, money, stored data or deleting. It goes straight to GitHub.
   - **Full**: everything else. A second agent uses the app and says yes or no, while GitHub runs the tests.
5. GitHub's tests pass, and it is merged. The project's test copy shows it.
6. You say "release". The checker first looks at the small changes together. A version that does not start is replaced by the one before.

A problem goes back to the builder, who still knows its work. After three failed tries the request stops and you get a message on Discord.

To pause one ticket, run `node achentic.mjs pause BU-1 "I need to check the wording"`. The reason is optional when pausing a project or everything. If the owner has pressed Go on for that ticket, add `--owner-asked` only if the owner asked you to pause it again.

## What is where

| | |
|---|---|
| `achentic.mjs` | the command |
| `src/hub.mjs`, `src/store.mjs` | the list, and who works on what |
| `src/worker.mjs` | one request from start to merge, on any computer |
| `src/agents.mjs`, `agents/` | the connections to Claude, ChatGPT and Grok, and what the agents are told |
| `src/lane.mjs`, `src/checks.mjs`, `src/security/` | the lanes, and the search for keys and unsafe code |
| `src/github.mjs`, `src/copies.mjs`, `src/release.mjs` | merging, test copies, releases and going back |
| `src/server.mjs`, `src/door.mjs`, `page/` | mission control and who may open it |
| `src/look.mjs` | the checker's browser |
| `test/` | what must never happen |

Setting it up: [SETUP.md](SETUP.md). Rules for every AI that works here: [AGENTS.md](AGENTS.md).
