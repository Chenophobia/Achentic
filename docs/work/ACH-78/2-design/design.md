# ACH-78 design: one file per agent

## Found
- Builder and judge texts and tool lists are in `lib/agents.mjs`, the writer's in `lib/docs.mjs`, the researchers' in `lib/arena.mjs`; models and efforts in `orchestrator.mjs` and `lib/models.mjs`.
- One launcher starts every agent. `--allowedTools` only pre-approves, so a tool not listed can still be used (Read, Edit, any MCP server).
- Claude 2.1.212: `CLAUDE_CODE_EFFORT_LEVEL` overrides a helper's own effort; empty counts as unset. The Agent tool takes a model and no effort.

## Shapes considered
- A JSON registry for settings plus text files: two places per agent. Rejected.
- Each researcher file repeating the shared arena protocol: seven copies, and a project's short lens file would lose it. Rejected.
- Chosen: `orchestrator/roles/*.md`, header plus body; `## ` sections for situational texts; `{name}` slots filled by the code.
  `researcher.md` holds the shared protocol and defaults; `researcher-<lens>.md` holds its own header and lens and wins over it.
  A project's own file gives the voice or the lens, and may set model, effort and engine, never tools.

## Enforcement
- `tools:` becomes `--tools` (what exists) and `--allowedTools` (what is approved), with `--strict-mcp-config`.
- Helpers: `searcher` (Haiku) and `coder` (Sonnet) passed by `--agents` at low effort; the existing worker hook refuses other helper types,
  larger models, forking skills and the arena. The builder's level goes by `--effort`; the variable is left empty so it cannot override the helpers.
- Precedence: ticket `Effort:`, then machine setting (logged), then the file (`hard-effort` on `Hardness: hard`).

## Removed or simplified
- Four tool constants, the prompt texts written out in code, `readLens`'s own header parser, `arena/lenses/` (moved), model and limit defaults in `orchestrator.mjs`.

## Files
`orchestrator/roles/*`, `lib/{roles (new),agents,docs,arena,lenses,models,checklist,waits,pipeline,helper-hook}.mjs`, `orchestrator.mjs`,
`worker-plugin/hooks/hooks.json`, `sensors/lib/tickets.mjs`, `mission-control/lib/{agents (new),worker}.mjs`, tests, READMEs, SETUP.md, template.

## Risks
- Real Claude is not run here: tool names and `--agents` fields come from its help and documentation.
- A builder can no longer use a helper pstack names; the refusal names the two it has.
- Agents lose MCP servers a machine had pre-approved.
