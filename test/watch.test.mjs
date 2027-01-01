import assert from "node:assert/strict";
import test from "node:test";
import * as host from "../src/host-watch.mjs";
import { createWatch } from "../src/watch.mjs";

test("a hung Docker command finishes within its deadline", { timeout: 5_000 }, async () => {
  const result = await host.dockerList({ file: process.execPath, args: ["-e", "setInterval(() => {}, 1000)"], timeout: 250 });
  assert.equal(result, null);
});

test("a missing live version only counts after release and outside release or rollback", async () => {
  const project = { id: "app", name: "App", live: { url: "http://app.test", commit: ["check"] } };
  const busy = new Map();
  const releases = { busy, liveOf: () => version, runs: async () => running };
  const hub = { store: { projects: { value: { app: project } } }, project: () => project };
  const titles = [];
  const alerts = { send: async (_, { title }) => titles.push(title) };
  let version;
  let running = "";
  const watch = createWatch({ hub, releases, alerts, answer: async () => true });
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
  await look(2);
  assert.deepEqual(titles, ["Down: App"]);
  running = "a".repeat(40);
  await look(1);
  assert.deepEqual(titles, ["Down: App", "Back up: App"]);
});
