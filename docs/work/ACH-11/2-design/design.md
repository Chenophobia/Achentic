# ACH-11 design

## Found
`examples/tiny-notes/tools/verify/{drive,doctor}.mjs` + `lib/{cdp,harness}.mjs` is a working, zero-dependency
pattern: a minimal CDP client over Node's WebSocket, and process lifecycle (free port, spawn app, spawn
headless Chrome, teardown by handle only). `mission-control/test/support/demo-home.mjs` builds a two-project
made-up home (`buildDemoHome`); without `--live` nothing keeps rewriting it, so a flow can mutate `state.json`
by hand and it holds. `orchestrator/lib/checklist.mjs`'s `FLOW_LINE` regex already expects drive output as
`[name] PASS` / `[name] FAIL: detail`, name matching `[\w.-]+`, plus a final `drive: N flow(s) passed` /
`drive: F of N flow(s) failed` line (seen in `review.test.mjs` and the demo fixtures) — that format is a fixed
constraint, not a choice. `mission-control/public/index.html` positions `#books`/`#overview` at mobile width
with `top:calc(var(--top) + var(--tabsh))`, but `--top`/`--tabsh` are hardcoded (72px / 35px) while `#top`
wraps to a taller, variable height once `#census` drops to its own row — the real cause of the ~80px overlap
in step 6.

## Shapes considered
- One server+Chrome for the whole run vs. per flow vs. per (flow, width). Per-flow reuse saves Chrome
  restarts but the "arrival" flow mutates `state.json`, so later widths of the same flow would start
  already-mutated. Chose per-(flow, width): fully isolated, same blast radius as tiny-notes, simplest to
  reason about; costs ~21 short-lived Chrome processes but stays under the time limit.
- Hardcode the 390px fix as a media-query pixel value vs. measure the real header height. Chose measuring
  `#top`/`#tabs` via `ResizeObserver` into `--top`/`--tabsh`, since the bug is that those vars go stale on wrap,
  not a wrong constant.

## Files touched
`tools/verify/lib/{cdp,harness,expect}.mjs`, `tools/verify/flows.mjs`, `tools/verify/drive.mjs`,
`mission-control/test/verify-drive.test.mjs` (the one test `scripts/gates.sh`'s existing glob can reach —
`scripts/gates.sh` itself is protected and is not touched), `mission-control/public/index.html` (the
`--top`/`--tabsh` fix), `mission-control/README.md`.

## Risks
Chrome cannot be started in this sandbox, so the flows are untested until the orchestrator's post-build run;
the CSS fix is reasoned from the stylesheet, not seen rendered. The 9s "no notice" wait runs once per width
(27s total) — tight against the 3-minute budget on a loaded machine.

## Removed or simplified
Replaces the hardcoded `setProperty('--tabsh', show ? '35px' : '0px')` and the fixed `--top:72px` assumption
with measured values, and drops the now-redundant `height:auto` override in the mobile media query (the base
rule carries it). No other duplicate logic exists to delete: `examples/tiny-notes`' verify tool is a separate
template example, not shared code with the root `tools/`.
