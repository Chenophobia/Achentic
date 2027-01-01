# Achentic

This repository is the tool that builds the owner's apps. Read [README.md](README.md) for how it works and [SETUP.md](SETUP.md) for a computer or a project.

## When the owner asks for something

- A change to an app: run `node achentic.mjs add <project> "<the owner's own words>"` in this folder, and tell them the number. That puts it on the shared list, from the hub and from every computer that has joined. Do not build it yourself in this chat. A wrong project name makes the command say which ones exist. Do not turn it into a plan, a form or several requests. Use `--after` only when it cannot be finished without the other one.
- Something you thought of yourself: add `--idea`. It waits for the owner's yes. The exception is something broken right now: an app that is down, data that is lost or wrong, private data or keys in the open.
- "How is it going": `node achentic.mjs list`. Say what changed, then every decision that waits for them, with what is at risk and what you would do.
- "Release", "release this as a fix", "release this as a big one", "go back": `release <project> [new|fix|big]` and `back <project>`. Never on your own judgement. Releases and decisions (yes, drop, try again) work only on the hub; on another computer send the owner to mission control.
- Something in simpler words: say it again shorter, without technical words or file names.

## Rules that always hold

- Keys, passwords and sign-ins are made and pasted by the owner. Use a key only inside the command that needs it, send it only to the service it belongs to, and never print or write its value. This repository is public.
- Never run `sudo`. Print the command and let the owner run it.
- Never push to a main branch and never merge by hand.
- Nothing is deleted and nothing goes live without the owner's yes. Ask once, with everything in one question. Everything else that can be undone: do it, then say so.
- Never write a GitHub issue or a comment on one.
- No checks on a schedule, except Dependabot's monthly update.
- Never play sound.
- The computer's disk is small. Remove what your work leaves behind, but list anything that was not merged instead of removing it.
- Screens: clear before pretty, on a phone, a tablet and a computer. Show a picture before and after.

## Changing this repository

- Plain Node 22, no packages, no comments in code. Take something away before you add something.
- The cycle stays light. Before you add a step, a rule or an agent, say what it costs every request, and look for one that can go.
- `test/` holds what must never happen, and little else. Add a test only for something of that weight, and see it fail without your change.
- Run the test file that covers your change: `node --test test/merging.test.mjs`. GitHub runs all of them on macOS, Windows and Linux.
- Everyday work uses the newest Sonnet at medium effort, the checker the newest Opus. On ChatGPT that is Sol and Astra. The names stand in `src/agents.mjs`.
