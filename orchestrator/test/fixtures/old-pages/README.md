# app-template

Starting point for an app that agents build: TypeScript strict, deterministic gates, CI and a fixed documentation tree.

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

A copy of this folder also needs the steps in [Start from this template](docs/how-to/start-from-this-template.md).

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

`npm run gates` prints `gates: ok` when every gate in [Gates](docs/reference/gates.md) passes. `npm run docs` checks the documentation against `scripts/docs-standard.json`.

## Documentation

- [Index of every page](docs/README.md)
- [Architecture](docs/architecture.md)
- [Gates](docs/reference/gates.md)

## License

Private, all rights reserved.
