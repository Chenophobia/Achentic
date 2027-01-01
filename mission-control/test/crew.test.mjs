import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { crewOf, helperRole, leadRole, stageOf } from "../lib/crew.mjs";
import { activity } from "../lib/transcript.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

const said = (...texts) => texts.map((text, index) => ({ at: `2026-12-16T10:0${index}:00.000Z`, text }));
const NOW = Date.parse("2026-12-16T10:30:00.000Z");

test("a helper's role comes from its type, then the files it wrote, then its task", () => {
  assert.equal(helperRole({ kind: "Explore", description: "Fix the server" }), "research");
  assert.equal(helperRole({ kind: "Plan", description: "x" }), "design");
  assert.equal(helperRole({ kind: "qa-tester", description: "Run it" }), "qa");
  assert.equal(helperRole({ kind: "general-purpose", description: "Do the work", files: ["src/client/App.tsx", "src/client/app.css"] }), "frontend");
  assert.equal(helperRole({ kind: "general-purpose", description: "Do the work", files: ["src/server/main.ts", "drizzle/0001.sql"] }), "backend");
  assert.equal(helperRole({ kind: "general-purpose", description: "Do the work", files: ["test/client/App.test.tsx"] }), "qa");
  assert.equal(helperRole({ kind: "general-purpose", description: "Investigate the failing sign-in", files: [] }), "research");
  assert.equal(helperRole({ kind: "general-purpose", description: "Build the settings page", files: [] }), "frontend");
  assert.equal(helperRole({ kind: "general-purpose", description: "Do the work", files: ["src/client/App.tsx", "src/server/main.ts"] }), "dev");
});

test("the builder is development unless its edits sit on one side, and the verifier is review", () => {
  assert.equal(leadRole("builder", { files: ["src/client/App.tsx", "docs/work/A-1/2-design/design.md"] }), "frontend");
  assert.equal(leadRole("builder", { files: ["src/client/App.tsx", "src/server/main.ts"] }), "dev");
  assert.equal(leadRole("builder", undefined), "dev");
  assert.equal(leadRole("verifier", { files: ["src/client/App.tsx"] }), "review");
});

test("the orchestrator log says which step of an attempt is running", () => {
  assert.equal(stageOf(said("A-1 Title: started: x")), "builder");
  assert.equal(stageOf(said("A-1 Title: started: x", "A-1 Title: attempt 1 · building")), "builder");
  assert.equal(stageOf(said("A-1 Title: attempt 1 · branch checks passed")), "gates");
  assert.equal(stageOf(said("A-1 Title: attempt 1 · gates passed")), "check");
  assert.equal(stageOf(said("A-1 Title: attempt 1 · check passed")), "verifier");
  assert.equal(stageOf(said("A-1 Title: attempt 1 · gates failed, sent back to the builder: x", "A-1 Title: attempt 2 · building")), "builder");
  assert.equal(stageOf(said("A-1 Title: attempt 1 · check passed", "A-1 Title: started: again")), "builder");
});

test("while a ticket builds, the builder and its unanswered helpers are working and the rest have left", () => {
  const live = {
    session: "s1",
    activity: {
      files: ["src/server/main.ts"],
      last: { tool: "Edit", text: "src/server/main.ts" },
      subagents: [
        { kind: "Explore", description: "Map the routes", done: true, startedAt: "2026-12-16T10:01:00.000Z", endedAt: "2026-12-16T10:02:00.000Z" },
        { kind: "general-purpose", description: "Write the page", files: ["src/client/Page.tsx"], done: false, last: { tool: "Write", text: "src/client/Page.tsx" }, startedAt: "2026-12-16T10:03:00.000Z", endedAt: "2026-12-16T10:04:00.000Z" },
      ],
    },
  };
  const crew = crewOf({ running: true, live, said: said("A-1 T: started: x", "A-1 T: attempt 1 · building"), now: NOW });
  assert.deepEqual(crew.map((member) => [member.name, member.role, member.state]), [
    ["Builder", "backend", "working"],
    ["Write the page", "frontend", "working"],
    ["Map the routes", "research", "left"],
  ]);
  assert.equal(crew[1].task, "Write src/client/Page.tsx");
  assert.equal(crew[1].endedAt, undefined);
});

test("during the gates the builder has left and an automatic QA check is working", () => {
  const runs = [{ role: "builder", attempt: 1, model: "sonnet", session: "s1", activity: { files: [], subagents: [] } }];
  const crew = crewOf({ running: true, runs, live: { session: "s1", activity: { files: [], subagents: [{ kind: "Explore", description: "x", done: false }] } }, said: said("A-1 T: attempt 1 · building", "A-1 T: attempt 1 · branch checks passed"), now: NOW });
  assert.deepEqual(crew.map((member) => [member.name, member.role, member.state, member.auto === true]), [
    ["Gates", "qa", "working", true],
    ["Builder", "dev", "left", false],
  ]);
});

test("the documentation writer works between the check and the verifier", () => {
  const runs = [{ role: "builder", attempt: 1, model: "sonnet", session: "s1", activity: { files: [], subagents: [] } }];
  const log = said("A-1 T: attempt 1 · building", "A-1 T: attempt 1 · branch checks passed", "A-1 T: attempt 1 · gates passed", "A-1 T: attempt 1 · check passed", "A-1 T: attempt 1 · documenting");
  assert.equal(stageOf(log), "docs");
  const writing = crewOf({ running: true, runs, live: { session: "s2", activity: { files: [], subagents: [] } }, said: log, now: NOW });
  assert.deepEqual(writing.map((member) => [member.name, member.role, member.state]), [["Documentation writer", "docs", "working"], ["Builder", "dev", "left"], ["Gates", "qa", "left"], ["Check", "qa", "left"]]);
  assert.equal(stageOf([...log, ...said("A-1 T: attempt 1 · documentation passed")]), "landing");
  assert.equal(stageOf(said("A-1 T: attempt 1 · the judge could not judge it, judging once more")), "verifier");
});

test("the security checks run after the project's own, and the next one arrives when they have passed", () => {
  const runs = [{ role: "builder", attempt: 1, model: "sonnet", session: "s1", activity: { files: [], subagents: [] } }];
  const judged = said("A-1 T: attempt 1 · building", "A-1 T: attempt 1 · branch checks passed", "A-1 T: attempt 1 · gates passed", "A-1 T: attempt 1 · check passed", "A-1 T: attempt 1 · security checks passed");
  const checking = judged.slice(0, -1);
  assert.equal(stageOf(checking), "security");
  assert.equal(stageOf(judged.filter((line) => !/check passed/.test(line.text)).slice(0, -1)), "check");
  assert.equal(stageOf(judged), "verifier");
  assert.equal(stageOf([...judged, ...said("A-1 T: attempt 1 · documenting", "A-1 T: attempt 1 · documentation passed", "A-1 T: attempt 1 · security checks passed")]), "landing");
  const live = { session: "s2", activity: { files: [], subagents: [] } };
  const names = (log, seats) => crewOf({ running: true, runs, live, said: log, seats, now: NOW }).map((member) => [member.name, member.state]);
  assert.deepEqual(names(checking), [["Security checks", "working"], ["Builder", "left"], ["Gates", "left"], ["Check", "left"]]);
  assert.deepEqual(names(judged), [["Verifier", "working"], ["Builder", "left"], ["Gates", "left"], ["Check", "left"], ["Security checks", "left"]]);
  assert.equal(names(checking, [{ ticket: "A-1", running: true }])[0][0], "Verifier");
});

test("the verifier arrives as a new session after the check", () => {
  const runs = [{ role: "builder", attempt: 1, model: "sonnet", session: "s1", activity: { files: [], subagents: [] } }];
  const log = said("A-1 T: attempt 1 · building", "A-1 T: attempt 1 · branch checks passed", "A-1 T: attempt 1 · gates passed", "A-1 T: attempt 1 · check passed");
  const fromTranscript = crewOf({ running: true, runs, live: { session: "s2", activity: { files: [], subagents: [], models: ["claude-opus-5"] } }, said: log, now: NOW });
  assert.deepEqual(fromTranscript.map((member) => [member.name, member.role, member.state]), [["Verifier", "review", "working"], ["Builder", "dev", "left"], ["Gates", "qa", "left"], ["Check", "qa", "left"]]);
  const stale = crewOf({ running: true, runs, live: { session: "s1", activity: { files: [], subagents: [] } }, said: log, now: NOW });
  assert.deepEqual(stale.map((member) => [member.name, member.state]), [["Verifier", "working"], ["Builder", "left"], ["Gates", "left"], ["Check", "left"]]);
});

test("a builder session resumed over two attempts is one person, and a finished ticket has nobody working", () => {
  const runs = [
    { role: "builder", attempt: 1, session: "s1", activity: { files: [], subagents: [{ kind: "Explore", description: "Look", done: false }] } },
    { role: "builder", attempt: 2, session: "s1", activity: { files: [], subagents: [{ kind: "Explore", description: "Look", done: false }] } },
    { role: "verifier", attempt: 2, session: "s2", activity: { files: [], subagents: [] } },
  ];
  const crew = crewOf({ runs, said: said("A-1 T: attempt 2 · gates passed", "A-1 T: ready to merge (PASS)"), now: NOW });
  assert.deepEqual(crew.map((member) => member.name), ["Builder", "Look", "Verifier", "Gates"]);
  assert.ok(crew.every((member) => member.state === "left"));
});

test("a transcript says which helpers have reported back and what each did last", () => {
  const home = tempDir("crew-");
  const project = join(home, "projects/-work-app");
  const row = (type, content) => JSON.stringify({ type, timestamp: "2026-12-16T10:00:00.000Z", message: { role: type, content } });
  mkdirSync(join(project, "s1/subagents"), { recursive: true });
  writeFileSync(join(project, "s1.jsonl"), [
    row("assistant", [{ type: "tool_use", id: "t1", name: "Agent", input: { description: "Map the routes", subagent_type: "Explore" } }]),
    row("assistant", [{ type: "tool_use", id: "t2", name: "Agent", input: { description: "Write the page", subagent_type: "general-purpose" } }]),
    row("user", [{ type: "tool_result", tool_use_id: "t1", content: "done" }]),
  ].join("\n"));
  writeFileSync(join(project, "s1/subagents/agent-a.jsonl"), row("assistant", [{ type: "tool_use", name: "Grep", input: { pattern: "route" } }]));
  writeFileSync(join(project, "s1/subagents/agent-a.meta.json"), JSON.stringify({ description: "Map the routes" }));
  writeFileSync(join(project, "s1/subagents/agent-b.jsonl"), row("assistant", [{ type: "tool_use", name: "Write", input: { file_path: "/work/app/src/client/Page.tsx" } }]));
  writeFileSync(join(project, "s1/subagents/agent-b.meta.json"), JSON.stringify({ description: "Write the page" }));
  const first = activity(home, "s1", "/work/app");
  assert.deepEqual(first.subagents.map((agent) => [agent.description, agent.done, agent.last.tool]), [["Map the routes", true, "Grep"], ["Write the page", false, "Write"]]);
  assert.equal(activity(home, "s1", "/work/app"), first);
  writeFileSync(join(project, "s1/subagents/agent-b.jsonl"), [row("assistant", [{ type: "tool_use", name: "Write", input: { file_path: "/work/app/src/client/Page.tsx" } }]), row("assistant", [{ type: "tool_use", name: "Bash", input: { command: "npm test" } }])].join("\n"));
  assert.equal(activity(home, "s1", "/work/app").subagents[1].last.tool, "Bash");
});

test("a working role and its helpers show the exact model of their own session, in words", () => {
  const log = said("A-1 T: started: x", "A-1 T: attempt 1 · building");
  const subagents = [
    { kind: "Explore", description: "Look", done: false, models: ["claude-opus-5-6[1m]"] },
    { kind: "Plan", description: "Think", done: false, models: [], askedModel: "haiku" },
  ];
  const arrived = crewOf({ running: true, live: { session: "s1", activity: { files: [], models: ["claude-sonnet-5-6"], subagents } }, said: log, now: NOW });
  assert.deepEqual(arrived.map((member) => [member.name, member.state, member.model]), [["Builder", "working", "Sonnet 5.6"], ["Look", "working", "Opus 5.6"], ["Think", "working", "haiku"]]);
  const runs = [{ role: "builder", attempt: 1, model: "sonnet", session: "s1", activity: { files: [], subagents: [] } }];
  const resumed = crewOf({ running: true, runs, live: { session: "s1", activity: { files: [], models: ["claude-sonnet-5", "claude-sonnet-5-6"], subagents: [] } }, said: log, now: NOW });
  assert.deepEqual(resumed.map((member) => [member.name, member.state, member.model]), [["Builder", "working", "Sonnet 5.6"]]);
});

test("a message the Claude program wrote itself does not hide the model of a working role", () => {
  const home = tempDir("crew-synthetic-");
  const project = join(home, "projects/-work-app");
  const row = (model) => JSON.stringify({ type: "assistant", timestamp: "2026-12-16T10:00:00.000Z", message: { role: "assistant", model, content: [] } });
  mkdirSync(project, { recursive: true });
  writeFileSync(join(project, "s1.jsonl"), `${row("claude-sonnet-5-6")}\n${row("<synthetic>")}\n`);
  const crew = crewOf({ running: true, live: { session: "s1", activity: activity(home, "s1", "/work/app") }, said: said("A-1 T: started: x"), now: NOW });
  assert.equal(crew[0].model, "Sonnet 5.6");
});

test("during an arena round the named researchers are working, then the judge, and earlier ones have left", () => {
  const runs = [
    { role: "researcher", lens: "sceptic", round: "research", session: "s1", model: "sonnet" },
    { role: "researcher", lens: "user-advocate", round: "research", session: "s2", model: "sonnet" },
  ];
  const started = said("A-1 T: started: x", "A-1 T: arena · research: Sceptic, User advocate");
  const first = crewOf({ running: true, said: started, now: NOW });
  assert.deepEqual(first.map((member) => [member.name, member.role, member.state]), [
    ["Sceptic researcher", "research", "working"],
    ["User advocate researcher", "research", "working"],
  ]);
  const judging = crewOf({ runs, running: true, said: [...started, ...said("A-1 T: arena · judging: Sceptic, User advocate")], now: NOW });
  assert.deepEqual(judging.map((member) => [member.name, member.role, member.state, member.model]), [
    ["Arena judge", "design", "working", undefined],
    ["Sceptic researcher", "research", "left", "sonnet"],
    ["User advocate researcher", "research", "left", "sonnet"],
  ]);
  const critique = crewOf({ runs, running: true, said: [...started, ...said("A-1 T: arena · critique: Sceptic, User advocate")], now: NOW });
  assert.deepEqual(critique.map((member) => [member.name, member.state, member.model]), [
    ["Sceptic researcher", "working", "sonnet"],
    ["User advocate researcher", "working", "sonnet"],
  ]);
  assert.equal(stageOf([...started, ...said("A-1 T: arena · decided: Winner: Sceptic", "A-1 T: attempt 1 · building")]), "builder");
});
