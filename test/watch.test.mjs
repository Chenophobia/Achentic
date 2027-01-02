import assert from "node:assert/strict";
import test from "node:test";
import { createHostWatch, dockerList } from "../src/host-watch.mjs";
import { createWatch } from "../src/watch.mjs";

test("a hung Docker command finishes within its deadline", { timeout: 5_000 }, async () => {
  const result = await dockerList({ file: process.execPath, args: ["-e", "setInterval(() => {}, 1000)"], timeout: 250 });
  assert.equal(result, null);
});

test("Docker alerts survive a hub restart and a deliberate stop stays quiet", async () => {
  const projects = [{ id: "app" }];
  const state = { value: {}, save: () => {} };
  const active = {};
  const sent = [];
  let at = Date.parse("2026-01-01T00:01:00Z");
  const finish = new Date(at - 10_000).toISOString();
  const rows = [
    ["broken", "app-web", "restarting", "Restarting (1)", "", "app"],
    ["stopped", "app-sidecar", "exited", "Exited (1)", "", "app"],
  ];
  let inventory = rows;
  const open = () => createHostWatch({
    state, active, clock: () => at,
    docker: async ({ args } = {}) => {
      if (args?.[0] === "events") return [["stopped", String((at - 9_000) * 1e6)]];
      if (args?.[0] === "inspect") return [["broken", "restarting", "1", "false", finish], ["stopped", "exited", "1", "false", finish]];
      return inventory;
    },
    notice: async (key, problem, project, message) => {
      if (Boolean(active[key]) === problem) return;
      if (problem) active[key] = true;
      else delete active[key];
      if (message) sent.push([project?.id, message.title]);
    },
  });
  let watch = open();
  await (await watch.checkDocker(projects)).report();
  inventory = null;
  const outage = await watch.checkDocker(projects);
  assert.deepEqual([...outage.blocked], ["app"]);
  await outage.report();
  at += 179_999;
  await (await watch.checkDocker(projects)).report();
  assert.deepEqual(sent, [["app", "Could not start"]]);
  at++;
  await (await watch.checkDocker(projects)).report();
  watch = open();
  await (await watch.checkDocker(projects)).report();
  inventory = rows;
  await (await watch.checkDocker(projects)).report();
  assert.deepEqual(sent, [["app", "Could not start"], [undefined, "Docker is down"], [undefined, "Docker is back"]]);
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
