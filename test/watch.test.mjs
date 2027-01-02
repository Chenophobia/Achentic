import assert from "node:assert/strict";
import test from "node:test";
import { createHostWatch, dockerList } from "../src/host-watch.mjs";
import { createWatch } from "../src/watch.mjs";

test("a hung Docker command finishes within its deadline", { timeout: 5_000 }, async () => {
  const result = await dockerList({ file: process.execPath, args: ["-e", "setInterval(() => {}, 1000)"], timeout: 250 });
  assert.equal(result, null);
});

test("container alerts require three broken looks and clear on recovery or removal", async () => {
  const project = { id: "budget" };
  const state = { value: {}, save: () => {} };
  const active = {};
  const sent = [];
  const name = "budget-web\nworker";
  const codeById = new Map([["reload-then-crash", 1], ["zero", 0], ["interrupt", 130], ["oom", 137], ["terminate", 143]]);
  const rows = [...codeById].map(([id]) => [id, id === "reload-then-crash" ? name : id, "exited", "some\tlabel\nvalue", "production"]);
  const encoded = await dockerList({
    file: process.execPath,
    args: ["-e", "console.log(JSON.stringify(JSON.parse(process.argv[1])))", JSON.stringify(rows[0])],
  });
  assert.deepEqual(encoded, [rows[0]]);
  let inventory = [encoded[0], ...rows.slice(1)];
  const open = () => createHostWatch({
    state, active,
    docker: async ({ args } = {}) => {
      if (!args) return inventory;
      assert.equal(args[0], "inspect");
      return args.slice(5).map((id) => [id, "exited", codeById.get(id)]);
    },
    notice: async (key, problem, owner, message) => {
      if (Boolean(active[key]) === problem) return;
      if (problem) {
        active[key] = true;
        sent.push([owner?.id, message.text]);
      } else delete active[key];
    },
  });
  let watch = open();
  const look = async (count) => {
    for (let i = 0; i < count; i++) await (await watch.checkDocker([project])).report();
  };
  const container = inventory[0];
  const alert = ["budget", `${name} stopped with exit code 1.`];
  await look(2);
  assert.deepEqual(sent, []);
  container[2] = "running";
  await look(1);
  container[2] = "exited";
  await look(2);
  assert.deepEqual(sent, []);
  await look(2);
  assert.deepEqual(sent, [alert]);
  watch = open();
  await look(3);
  assert.deepEqual(sent, [alert]);
  codeById.set(container[0], 137);
  await look(1);
  container[2] = "restarting";
  await look(3);
  assert.deepEqual(sent, [alert, ["budget", `${name} keeps restarting.`]]);
  inventory = inventory.slice(1);
  await look(1);
  assert.deepEqual(active, {});
});

test("a container name takes precedence over its Compose stack during a Docker outage", async () => {
  const projects = [{ id: "budget" }, { id: "production" }];
  const state = { value: {}, save: () => {} };
  const active = {};
  const sent = [];
  let at = 0;
  let inventory = [["one", "budget", "running", "", "production"]];
  const open = () => createHostWatch({
    state, active, clock: () => at, docker: async () => inventory,
    notice: async (key, problem, _project, message) => {
      if (Boolean(active[key]) === problem) return;
      active[key] = problem;
      sent.push(message.title);
    },
  });
  let watch = open();
  await (await watch.checkDocker(projects)).report();
  inventory = null;
  const outage = await watch.checkDocker(projects);
  assert.deepEqual([...outage.blocked], ["budget"]);
  await outage.report();
  at = 179_999;
  await (await watch.checkDocker(projects)).report();
  assert.deepEqual(sent, []);
  at++;
  await (await watch.checkDocker(projects)).report();
  watch = open();
  await (await watch.checkDocker(projects)).report();
  inventory = [];
  await (await watch.checkDocker(projects)).report();
  assert.deepEqual(sent, ["Docker is down", "Docker is back"]);
});

test("a missing live version only counts after release and outside release or rollback", async () => {
  const project = { id: "app", name: "App", live: { url: "http://app.test", commit: ["check"] } };
  const busy = new Map();
  const releases = { busy, liveOf: () => version, runs: async () => running };
  let saved = "{}";
  const projects = { value: { app: project } };
  const titles = [];
  const alerts = { send: async (_, { title }) => titles.push(title) };
  let version;
  let running = "";
  const open = () => {
    const value = JSON.parse(saved);
    const watch = { value, save: () => { saved = JSON.stringify(value); } };
    const hub = { store: { projects, watch }, project: () => project };
    return createWatch({ hub, releases, alerts, answer: async () => true });
  };
  let watch = open();
  const look = async (count) => {
    for (let i = 0; i < count; i++) await watch.live();
  };

  await look(3);
  assert.deepEqual(titles, []);
  version = { version: "1.0.0" };
  await look(2);
  for (const action of ["Releasing", "Going back"]) {
    busy.set("app", action);
    await look(3);
    assert.deepEqual(titles, []);
  }
  busy.clear();
  await look(2);
  assert.deepEqual(titles, []);
  await look(1);
  assert.deepEqual(titles, ["Down: App"]);
  watch = open();
  await look(3);
  assert.deepEqual(titles, ["Down: App"]);
  running = "a".repeat(40);
  await look(1);
  assert.deepEqual(titles, ["Down: App", "Back up: App"]);
});
