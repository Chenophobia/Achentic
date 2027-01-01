# app-template

Starting point for an app that agents build: TypeScript strict, deterministic gates and CI.

**Status:** a template. Replace this line with where the app runs and how finished it is.

## Why

Agents build faster than a person can review. This template makes the checks do the reviewing: every rule that matters is a gate that fails. It is not an app. `src/` holds a placeholder that greets a name.

## Requirements

- Node 22.6 or later
- Claude Code, for the two plugins the agent rules name

## Install

```sh
npm ci
```

## Usage

```sh check
npm start
```

It prints `Hello, world`.

## Development

```sh
npm run gates
npm run docs
```

`npm run gates` prints `gates: ok` when every gate passes. `npm run docs` checks this page and `AGENTS.md` against `scripts/docs-standard.json`.

## License

Private, all rights reserved.
