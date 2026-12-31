import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { setLimit, takeWorker } from "../../orchestrator/lib/workers.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";
import { createMissionControl } from "../server.mjs";

const servers = [];

after(() => {
  for (const made of servers) made.close();
});

const IDS = ["APP-1", "APP-2", "APP-3", "APP-4"];
const TO_REVIEW = ["building", "branch checks passed", "gates passed"];

function project(steps) {
  const root = tempDir("mc-waiting-");
  const repo = join(root, "repo");
  const home = join(root, "home");
  const dir = join(home, "app");
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  mkdirSync(join(dir, "lock"), { recursive: true });
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
  writeFileSync(join(dir, "repo"), repo);
  writeFileSync(join(dir, "lock/pid"), String(process.pid));
  const log = IDS.flatMap((id) => {
    writeFileSync(join(repo, `tickets/ready/${id}.md`), `# ${id}\n`);
    mkdirSync(join(dir, "worktrees", id), { recursive: true });
    return [`${id} T: started: x`, ...steps.map((step) => `${id} T: attempt 1 · ${step}`)];
  });
  writeFileSync(join(dir, "orchestrator.log"), log.map((line) => `2026-12-31T10:00:00.000Z ${line}\n`).join(""));
  return { home, dir };
}

const ask = (home, id, extra = {}) => takeWorker(home, `${id}-${extra.lens ?? "seat"}`, { app: "app", ticket: id, pid: process.pid, ...extra });

async function seen(home) {
  const server = createMissionControl({ home, claudeHome: "", token: "" });
  servers.push(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const get = async (path) => (await fetch(`http://127.0.0.1:${server.address().port}${path}`)).json();
  const count = await get("/api/workforce");
  const listed = await get("/api/apps/app/tickets");
  const tickets = listed.tickets ?? listed;
  return {
    total: count.total,
    working: Object.fromEntries(count.roles.filter((role) => role.working > 0).map((role) => [role.id, role.working])),
    crew: (id) => tickets.find((ticket) => ticket.id === id).crew.map((member) => [member.name, member.state]),
  };
}

test("tickets that only wait for a free worker are counted nowhere, and show the step that comes next", async () => {
  const { home } = project(TO_REVIEW);
  setLimit(home, "total", 0);
  for (const id of IDS) assert.equal(ask(home, id), false);
  const count = await seen(home);
  assert.deepEqual([count.total, count.working], [0, {}]);
  assert.deepEqual(count.crew("APP-1"), [["Verifier", "next"], ["Gates", "left"]]);
});

test("a step that waits to build is next, not at work", async () => {
  const { home } = project(["building"]);
  setLimit(home, "total", 0);
  for (const id of IDS) ask(home, id);
  const count = await seen(home);
  assert.equal(count.total, 0);
  assert.deepEqual(count.crew("APP-1"), [["Builder", "next"]]);
});

test("tickets paused at the account's limit leave the run counted nowhere", async () => {
  const { home, dir } = project([]);
  writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: Object.fromEntries(IDS.map((id) => [id, { status: "resume", notBefore: "2999-01-01T00:00:00.000Z" }])), days: {} }));
  rmSync(join(dir, "worktrees"), { recursive: true });
  const count = await seen(home);
  assert.deepEqual([count.total, count.working], [0, {}]);
});

test("gates and checks that really run still count, and so does a reviewer at work", async () => {
  const gates = await seen(project(["building", "branch checks passed"]).home);
  assert.deepEqual(gates.working, { gates: 4, logistics: 1 });
  const { home } = project(TO_REVIEW);
  ask(home, "APP-1");
  setLimit(home, "total", 1);
  for (const id of IDS.slice(1)) ask(home, id);
  const reviewing = await seen(home);
  assert.deepEqual(reviewing.working, { review: 1, logistics: 1 });
  assert.deepEqual(reviewing.crew("APP-1"), [["Verifier", "working"], ["Gates", "left"]]);
  assert.deepEqual(reviewing.crew("APP-2"), [["Verifier", "next"], ["Gates", "left"]]);
});

async function researchers(first, second) {
  const { home, dir } = project([`arena · research: ${first}, ${second}`]);
  for (const id of IDS.slice(1)) rmSync(join(dir, "worktrees", id), { recursive: true });
  setLimit(home, "total", 1);
  ask(home, "APP-1", { lens: first });
  ask(home, "APP-1", { lens: second });
  return (await seen(home)).crew("APP-1");
}

test("a lens whose file name differs from its name is counted at work, and shows as next while it waits", async () => {
  assert.deepEqual(await researchers("User Experience", "Speed"), [["User experience researcher", "working"], ["Speed researcher", "next"]]);
  assert.deepEqual(await researchers("Speed", "User Experience"), [["Speed researcher", "working"], ["User experience researcher", "next"]]);
});

test("seats taken before researchers were told apart leave them showing as at work", async () => {
  const { home, dir } = project(["arena · research: Speed, Sceptic"]);
  for (const id of IDS.slice(1)) rmSync(join(dir, "worktrees", id), { recursive: true });
  ask(home, "APP-1");
  assert.deepEqual((await seen(home)).crew("APP-1"), [["Speed researcher", "working"], ["Sceptic researcher", "working"]]);
});

test("researchers are told apart: the one with a worker works, the one without is next", async () => {
  const { home, dir } = project(["arena · research: Speed, Sceptic"]);
  setLimit(home, "total", 1);
  ask(home, "APP-1", { lens: "speed" });
  ask(home, "APP-1", { lens: "sceptic" });
  for (const id of IDS.slice(1)) rmSync(join(dir, "worktrees", id), { recursive: true });
  const count = await seen(home);
  assert.deepEqual(count.crew("APP-1"), [["Speed researcher", "working"], ["Sceptic researcher", "next"]]);
});
