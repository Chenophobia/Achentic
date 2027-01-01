import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { readLimits, setLimit, takeWorker }from "../../orchestrator/lib/workers.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";
import { tickets } from "../lib/data.mjs";
import { createMissionControl } from "../server.mjs";

function home() {
  const root = tempDir("mc-limits-");
  const repo = join(root, "repo");
  const dir = join(root, "home/app");
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(repo, "tickets/ready/APP-1.md"), "# One\n");
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
  writeFileSync(join(dir, "repo"), repo);
  writeFileSync(join(dir, "orchestrator.json"), '{"parallel":1}');
  writeFileSync(join(dir, "orchestrator.log"), "");
  return { root: join(root, "home"), app: { name: "app", dir, repo } };
}

async function served(config, use) {
  const server = createMissionControl(config);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/limits`;
  const ask = async (body, headers = {}) => {
    const response = await fetch(url, body === undefined ? { headers } : { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  try {
    await use(ask);
  } finally {
    server.close();
  }
}

test("the page reads the numbers, and a press saves one that outlives the server", async () => {
  const { root } = home();
  await served({ home: root }, async (ask) => {
    assert.deepEqual((await ask()).body.total, { value: 1, set: false, busy: 0, given: 1 });
    const saved = await ask({ name: "app", value: 3 });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.projects.map(({ name, cap, set, working }) => ({ name, cap, set, working })), [{ name: "app", cap: 3, set: true, working: 0 }]);
    assert.equal((await ask({ name: "total", value: 6 })).status, 200);
  });
  await served({ home: root }, async (ask) => assert.equal((await ask()).body.total.value, 6));
});

test("the server gives the total, the parts, the machine and the plan, and refuses more than the total", async () => {
  const { root } = home();
  setLimit(root, "total", 2);
  await served({ home: root }, async (ask) => {
    const { body } = await ask();
    assert.deepEqual([body.total.value, body.total.given, body.machine, body.plan.week.known], [2, 1, null, "not known"]);
    const refused = await ask({ name: "app", value: 3 });
    assert.equal(refused.status, 400);
    assert.match(refused.body.error, /Only 2 agents can be given out/);
  });
});

test("a number that makes no sense is refused in a sentence and nothing changes", async () => {
  const { root } = home();
  await served({ home: root }, async (ask) => {
    assert.deepEqual(await ask({ name: "app", value: 101 }), { status: 400, body: { error: "A project's cap must be a whole number from 0 to 100." } });
    assert.equal((await ask({ name: "total", value: -1 })).status, 400);
    assert.equal((await ask({ name: "other", value: 1 })).status, 404);
  });
  assert.deepEqual(readLimits(root), { total: undefined, projects: {} });
});

test("a change is refused without the access word, from another site and in the view-only mode", async () => {
  const { root } = home();
  const change = { name: "total", value: 2 };
  await served({ home: root, token: "word" }, async (ask) => {
    assert.equal((await ask(change)).status, 401);
    assert.equal((await ask(change, { authorization: "Bearer word", origin: "http://elsewhere.example" })).status, 403);
    assert.equal((await ask(change, { authorization: "Bearer word", "content-type": "text/plain" })).status, 403);
  });
  await served({ home: root, viewOnly: true }, async (ask) => {
    assert.equal((await ask(change)).status, 403);
    assert.equal((await ask()).status, 200);
  });
  assert.equal(readLimits(root).total, undefined);
});

test("a ticket under way whose next step is held says its project is paused", () => {
  const { root, app } = home();
  mkdirSync(join(app.dir, "lock"));
  mkdirSync(join(app.dir, "worktrees/APP-1"), { recursive: true });
  writeFileSync(join(app.dir, "lock/pid"), String(process.pid));
  writeFileSync(join(app.dir, "state.json"), JSON.stringify({ tickets: {}, days: {}, working: { "APP-1": {} } }));
  setLimit(root, "app", 0);
  takeWorker(root, "seat", { app: "app", ticket: "APP-1", pid: process.pid });
  const found = tickets(app).find((one) => one.id === "APP-1");
  assert.deepEqual([found.status, found.held], ["building", "Paused: this project's cap is 0"]);
});

test("a request with nothing in it is refused in a sentence", async () => {
  const { root } = home();
  await served({ home: root }, async (ask) => {
    for (const body of [null, 5, {}]) assert.deepEqual(await ask(body), { status: 400, body: { error: "Say which number to set: the total, or a project's cap." } });
  });
});

test("a waiting ticket names the number that holds it", () => {
  const { root, app } = home();
  const held = () => tickets(app).find((one) => one.id === "APP-1").held;
  assert.equal(held(), undefined);
  setLimit(root, "app", 0);
  assert.equal(held(), "Paused: this project's cap is 0");
  setLimit(root, "total", 0);
  assert.equal(held(), "Paused: the total is 0");
});
