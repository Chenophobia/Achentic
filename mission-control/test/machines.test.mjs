import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createMachines } from "../lib/machines.mjs";
import { report, snapshot, stateOf } from "../reporter.mjs";
import { createMissionControl } from "../server.mjs";

const servers = [];

async function serve(config) {
  const made = createMissionControl({ home: mkdtempSync(join(tmpdir(), "mc-home-")), claudeHome: "", token: "", ...config });
  await new Promise((resolve) => made.listen(0, "127.0.0.1", resolve));
  servers.push(made);
  return `http://127.0.0.1:${made.address().port}`;
}

after(() => {
  for (const made of servers) made.close();
});

function user(text, extra = {}) {
  return { type: "user", timestamp: "2026-12-16T01:00:00.000Z", cwd: "C:\\Dev\\space-game", message: { role: "user", content: text }, ...extra };
}

function uses(name, input) {
  return { type: "assistant", timestamp: "2026-12-16T01:00:05.000Z", cwd: "C:\\Dev\\space-game", message: { role: "assistant", model: "claude-opus-5-5", stop_reason: "tool_use", content: [{ type: "tool_use", name, input }] } };
}

function says(text) {
  return { type: "assistant", timestamp: "2026-12-16T01:00:09.000Z", message: { role: "assistant", model: "claude-opus-5-5", stop_reason: "end_turn", content: [{ type: "text", text }] } };
}

function write(file, rows, ageMs = 0) {
  writeFileSync(file, `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`);
  const at = new Date(Date.now() - ageMs);
  utimesSync(file, at, at);
}

function claudeHome() {
  const home = mkdtempSync(join(tmpdir(), "claude-home-"));
  const project = join(home, "projects", "C--Dev-space-game");
  mkdirSync(join(project, "busy", "subagents"), { recursive: true });
  write(join(project, "busy.jsonl"), [user("<command-name>/x</command-name> Add a jump to the player ship"), uses("Agent", { description: "Model the ship" }), uses("Bash", { command: "UnrealEditor-Cmd.exe Game.uproject -run=tests" })]);
  write(join(project, "busy", "subagents", "agent-a1.jsonl"), [user("Model the ship in Blender"), uses("Bash", { command: "blender.exe --background --python ship.py" })]);
  writeFileSync(join(project, "busy", "subagents", "agent-a1.meta.json"), JSON.stringify({ description: "Model the ship", agentType: "general-purpose" }));
  write(join(project, "busy", "subagents", "agent-a2.jsonl"), [user("Check the textures"), says("Textures are fine.")]);
  write(join(project, "answered.jsonl"), [user("What does this function do?"), says("It moves the ship.")], 60_000);
  write(join(project, "yesterday.jsonl"), [user("Old work"), says("Done.")], 26 * 60 * 60_000);
  writeFileSync(join(project, "broken.jsonl"), "not json\n");
  return home;
}

test("a session is working while a tool runs or the model is answering, and idle once it has answered", () => {
  assert.equal(stateOf([user("go"), uses("Bash", { command: "build" })], 5 * 60_000), "working");
  assert.equal(stateOf([user("go"), uses("Bash", { command: "build" })], 20 * 60_000), "idle");
  assert.equal(stateOf([user("go")], 30_000), "working");
  assert.equal(stateOf([user("go")], 10 * 60_000), "idle");
  assert.equal(stateOf([user("go"), says("done")], 1000), "idle");
  assert.equal(stateOf([], 0), "idle");
});

test("the snapshot lists recent sessions with their folder, title, last action and helper agents", () => {
  const sessions = snapshot(claudeHome());
  assert.deepEqual(sessions.map((one) => one.id).sort(), ["answered", "busy"]);
  const busy = sessions.find((one) => one.id === "busy");
  assert.equal(busy.project, "space-game");
  assert.equal(busy.title, "Add a jump to the player ship");
  assert.equal(busy.state, "working");
  assert.equal(busy.model, "claude-opus-5-5");
  assert.deepEqual({ tool: busy.last.tool, text: busy.last.text }, { tool: "Bash", text: "UnrealEditor-Cmd.exe Game.uproject -run=tests" });
  assert.deepEqual(busy.helpers.map((helper) => [helper.description, helper.kind, helper.state]).sort(), [["Check the textures", "agent", "idle"], ["Model the ship", "general-purpose", "working"]]);
  assert.equal(sessions.find((one) => one.id === "answered").state, "idle");
});

test("a report from another machine shows up in mission control with its counts", async () => {
  const base = await serve({});
  assert.deepEqual(await (await fetch(`${base}/api/machines`)).json(), []);
  await report({ url: `${base}/`, name: "CHENANIGANS", claudeHome: claudeHome(), token: "" });
  const [machine] = await (await fetch(`${base}/api/machines`)).json();
  assert.equal(machine.name, "CHENANIGANS");
  assert.equal(machine.online, true);
  assert.equal(machine.working, 1);
  assert.equal(machine.helpers, 1);
  assert.equal(machine.sessions.length, 2);
  const page = await (await fetch(`${base}/`)).text();
  assert.match(page, /id="dw-machines"/);
  assert.match(page, /\/api\/machines/);
});

test("with an access word set, a report needs it and the list stays closed without it", async () => {
  const base = await serve({ token: "open-sesame" });
  await assert.rejects(report({ url: base, name: "pc", claudeHome: claudeHome(), token: "wrong" }), /401/);
  assert.equal((await fetch(`${base}/api/machines`)).status, 401);
  await report({ url: base, name: "pc", claudeHome: claudeHome(), token: "open-sesame" });
  const listed = await (await fetch(`${base}/api/machines`, { headers: { authorization: "Bearer open-sesame" } })).json();
  assert.equal(listed[0].name, "pc");
});

test("a report from a web page on another site, a bad name or a non-JSON body is refused", async () => {
  const base = await serve({});
  const post = (path, headers, body = "{}") => fetch(`${base}${path}`, { method: "POST", headers, body });
  assert.equal((await post("/api/machines/pc", { "content-type": "application/json", origin: "http://evil.example" })).status, 403);
  assert.equal((await post("/api/machines/pc", { "content-type": "text/plain" })).status, 403);
  assert.equal((await post("/api/machines/a%20b", { "content-type": "application/json" })).status, 400);
  assert.equal((await post("/api/machines/pc", { "content-type": "application/json" }, "{")).status, 400);
  assert.deepEqual(await (await fetch(`${base}/api/machines`)).json(), []);
});

test("a machine that stops reporting goes offline, hides its sessions and is forgotten after a day", () => {
  const machines = createMachines();
  const start = Date.parse("2026-12-16T01:00:00Z");
  machines.record("pc", { platform: "win32", sessions: [{ id: "s", project: "game", state: "working", helpers: [{ state: "working" }, { state: "idle" }] }] }, start);
  assert.deepEqual([machines.list(start + 5000)[0].online, machines.list(start + 5000)[0].working, machines.list(start + 5000)[0].helpers], [true, 1, 1]);
  const late = machines.list(start + 60_000)[0];
  assert.deepEqual([late.online, late.working, late.sessions.length], [false, 0, 0]);
  assert.deepEqual(machines.list(start + 25 * 60 * 60_000), []);
});

test("what a reporter sends is cut to size and stripped of anything unexpected", () => {
  const machines = createMachines();
  machines.record("pc", { platform: 7, sessions: [{ id: "s", title: "x".repeat(5000), state: "exploding", lastAt: "never", last: { tool: {}, text: "y".repeat(5000) }, helpers: "many", extra: "<script>" }, "junk"] });
  const [first, second] = machines.list()[0].sessions;
  assert.equal(first.title.length, 200);
  assert.equal(first.state, "idle");
  assert.equal(first.lastAt, undefined);
  assert.deepEqual([first.last.tool, first.last.text.length], ["", 200]);
  assert.deepEqual(first.helpers, []);
  assert.equal(first.extra, undefined);
  assert.equal(second.id, "");
  for (let n = 0; n < 30; n += 1) machines.record(`m${n}`, {});
  assert.equal(machines.list().length, 20);
});
