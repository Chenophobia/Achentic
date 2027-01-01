# Achentic

## What this app is

The tooling for an agentic development cycle: an orchestrator that walks tickets through build, gates and a verdict, sensors that watch live apps, and a template for new app repositories. It is not an app itself. It runs on the owner's machine every day.

## Commands

Install: nothing. Plain Node 22, no dependencies.
Checks: `sh scripts/gates.sh`
Tests while you build: `node --test <the files that cover what you changed>`
Try it: `node tools/verify/drive.mjs all`

## Where things are

- `orchestrator/` the run, its roles and its tests
- `mission-control/` the web page
- `sensors/` the watchers of live apps
- `intake/` notes that come in
- `setup/` setting up a machine
- `template/` what a new project starts from
- `docs/` guide pages
- `tickets/` the work

More: the notes of this project, on the disk named in the setting `ACHENTIC_NOTES`, in the folder with this project's name. Read `architecture.md` and the notes of the features you are about to change.

## Rules only this app has

- Read `CLAUDE.md` until its rules have moved here.
- Never push to a default branch and never merge by hand.
- Never run `sudo`, and never type or create a password, token or key.
- This repository is public, and so is everything under `docs/work/`.

## Code rules

Plain `.mjs`. No comments under `orchestrator/` and `sensors/`. A change to the orchestrator or a sensor needs a test that fails without it.

## Never

- Edit `template/scripts/`, `template/biome.json`, `template/tsconfig.json` or `template/knip.json` to make something pass.
- Change the checks or this file.
- Write a key or a password anywhere.

## Done means

The checks pass, the ticket's own check passes, what was run is recorded in `docs/05-unverified.md`, and the report says what was not tested.
