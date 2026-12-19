---
type: explanation
title: Architecture
sources:
  - src/
  - scripts/
---

# Architecture

## Purpose

A placeholder program that proves the toolchain works end to end. The real app replaces `src/` and `test/` and rewrites this page.

## Context

```mermaid
flowchart LR
  person[Person at a terminal] -->|name| app[The app]
  app -->|greeting| person
```

## Parts

```mermaid
flowchart LR
  main[src/main.ts] --> greeting[src/greeting.ts]
```

## Code map

| Path | Responsible for |
| --- | --- |
| `src/` | The app. `main.ts` is the entry point. |
| `test/` | Tests, mirroring `src/`. |
| `scripts/` | The gates and the documentation check. Agents never edit them. |
| `tickets/` | Work for agents, one file per ticket. |
| `docs/` | This documentation. `docs/work/` holds each ticket's notes. |

## Rules the code cannot show

- Code carries no comments. A reason that cannot live in code goes on a page under `docs/explanation/`.
- Data from outside is `unknown` until it is parsed.
- The files under `scripts/`, the lint settings and `.github/` change only through a pull request a person asks for.

## Cross-cutting concerns

Errors are thrown as built-in error types and reach the top level. There is no configuration, no network access and no stored data.

## Deployment

Not deployed.

## Decisions

Decision records live in `docs/adr/`, one file per ticket. There are none.
