# Achentic

This repository is the tool that builds the owner's apps. Read [README.md](README.md) for how it works and [SETUP.md](SETUP.md) for a computer or a project.

## When the owner asks for something

- Run these commands with `node achentic.mjs` on the hub or any joined computer.
- For an app change, run `list` first. If an open ticket asks for the same result, use `add-to <id> "<the owner's own words>"`. Otherwise use `add <project> "<the owner's own words>"`. Give the owner the ticket number. Two things that can be finished separately are two tickets without a dependency.
- "How is it going" means `list` (or `list --json` for the AI). "What happened with this ticket" means `show <id>`. Say what changed and which decisions are waiting.
- Give each new ticket a `--tldr "…"` in plain words. Say what the owner will notice in one or two short sentences, up to 200 characters. Leave out code names, test counts and conditions. Use `tldr <id> "…" --title "…"` to correct the words later.
- "Yes", "drop it", "try again", "pause", "go on", and "move it up" mean `yes`, `drop`, `again`, `pause`, `resume`, and `up` with the ticket number. Use `up <id> --both` to move its prerequisites too. Use a project name or `everything` with `pause` and `resume` for a wider scope.
- "Release", "release this as a fix", "release this as a big one", and "go back" mean `release <project> [new|fix|big]` and `back <project>`.
- Use `add --idea` for something you thought of yourself. Get the owner's explicit yes in this chat before building your idea, dropping or deleting anything, releasing, or going back.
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
- Run the test file that covers your change: `node --test test/merging.test.mjs`. GitHub runs them on Windows and Linux. The hub runs them on macOS before a new version goes live.
- Everyday work uses the newest Sonnet at medium effort, the checker the newest Opus. On ChatGPT that is Sol and Astra. The names stand in `src/agents.mjs`.
