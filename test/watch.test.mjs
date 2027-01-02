import assert from "node:assert/strict";
import test from "node:test";
import { createHostWatch, dockerList } from "../src/host-watch.mjs";
import { createWatch } from "../src/watch.mjs";

test("a hung Docker command finishes within its deadline", { timeout: 5_000 }, async () => {
  const result = await dockerList({ file: process.execPath, args: ["-e", "setInterval(() => {}, 1000)"], timeout: 250 });
  assert.equal(result, null);
});

test("a crash seen before Docker restarts still raises an alert after its history is gone", async () => {
  const project = { id: "budget" };
  let saved = "{}";
  const active = {};
  const sent = [];
  let at = Date.parse("2026-01-01T00:01:00Z");
  let online = true;
  let event = () => {};
  let finished;
  const open = () => {
    const value = JSON.parse(saved);
    const state = { value, save: () => { saved = JSON.stringify(value); } };
    return createHostWatch({
      state, active, clock: () => at,
      listen: (receive) => { event = receive; return async () => {}; },
      docker: async ({ args } = {}) => {
        if (args?.[0] === "events") return [];
        if (args?.[0] === "inspect") return ["crashed", "stopped"].map((id) => [
          id, "exited", "1", "false", finished, "2026-01-01T00:00:00Z",
        ]);
        if (!online) return null;
        return ["crashed", "stopped"].map((id) => [id, `budget-${id}`, finished ? "exited" : "running", finished ? "Exited (1)" : "Up"]);
      },
      notice: async (key, problem, _project, message) => {
        if (problem && !active[key]) sent.push(message.text);
        active[key] = problem;
      },
    });
  };
  let watch = open();
  await (await watch.checkDocker([project])).report();
  at += 1000;
  event([at - 1, "kill", "stopped"]);
  finished = new Date(at).toISOString();
  event([at + 1, "die", "crashed"]);
  event([at + 2, "die", "stopped"]);
  online = false;
  await (await watch.checkDocker([project])).report();
  await watch.stop();
  watch = open();
  at += 60_000;
  online = true;
  await (await watch.checkDocker([project])).report();
  assert.deepEqual(sent, ["budget-crashed stopped with exit code 1."]);
  await watch.stop();
});

test("Docker alerts reach Budget, survive a restart, and do not treat expired stop history as a crash", async () => {
  const projects = [{ id: "budget" }, { id: "production" }];
  const state = { value: {}, save: () => {} };
  const active = {};
  const sent = [];
  let at = Date.parse("2026-01-01T00:01:00Z");
  const finished = at - 10_000;
  const finish = new Date(finished).toISOString();
  const event = (offset, ...details) => [String((finished + offset) * 1e6), ...details];
  const rows = [
    ["broken", "budget", "exited", "Exited (1)", "", "production"],
    ["stopped", "budget-sidecar", "exited", "Exited (1)", "", "budget"],
    ["old-stop", "budget-old", "exited", "Exited (1)", "", "budget"],
  ];
  let inventory = rows;
  let events = [event(-1), event(1, "die", "broken"), event(2, "die", "stopped"), event(3, "stop", "stopped")];
  const open = () => createHostWatch({
    state, active, clock: () => at,
    listen: () => async () => {},
    docker: async ({ args } = {}) => {
      if (args?.[0] === "events") return events;
      if (args?.[0] === "inspect") return [
        ["broken", "exited", "1", "false", finish],
        ["stopped", "exited", "1", "false", finish],
        ["old-stop", "exited", "1", "false", new Date(finished - 20_000).toISOString()],
      ];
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
  assert.deepEqual(sent, [["budget", "Could not start"]]);
  inventory = null;
  const outage = await watch.checkDocker(projects);
  assert.deepEqual([...outage.blocked], ["budget"]);
  await outage.report();
  at += 179_999;
  await (await watch.checkDocker(projects)).report();
  assert.deepEqual(sent, [["budget", "Could not start"]]);
  at++;
  await (await watch.checkDocker(projects)).report();
  watch = open();
  await (await watch.checkDocker(projects)).report();
  inventory = rows;
  events = [event(1, "die", "broken"), event(2, "die", "stopped")];
  await (await watch.checkDocker(projects)).report();
  events = [];
  await (await watch.checkDocker(projects)).report();
  assert.deepEqual(sent, [["budget", "Could not start"], [undefined, "Docker is down"], [undefined, "Docker is back"]]);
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
