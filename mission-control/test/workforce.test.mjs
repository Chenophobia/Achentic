import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { after, test } from "node:test";
import { createHistory, headcount, sensorKinds } from "../lib/workforce.mjs";
import { createMissionControl } from "../server.mjs";
import { buildDemoHome, demoMachineReport } from "./support/demo-home.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

const servers = [];

after(() => {
  for (const made of servers) made.close();
});

async function serve(config) {
  const made = createMissionControl(config);
  await new Promise((resolve) => made.listen(0, "127.0.0.1", resolve));
  servers.push(made);
  return `http://127.0.0.1:${made.address().port}`;
}

const member = (role, state, extra = {}) => ({ role, state, ...extra });

test("the headcount counts working crew by role, in a fixed order, and leaves out who has left", () => {
  const apps = [
    {
      name: "notes",
      running: true,
      sensors: ["uptime", "errors"],
      tickets: [
        { id: "NOT-1", status: "building", crew: [member("dev", "working"), member("research", "working"), member("research", "working"), member("frontend", "left"), member("qa", "working", { auto: true })] },
        { id: "NOT-2", status: "building", crew: [member("review", "working"), member("qa", "left", { auto: true }), member("mystery", "working")] },
        { id: "NOT-3", status: "queued", crew: [] },
        { id: "NOT-4", status: "review" },
      ],
    },
    { name: "idle", running: false, sensors: [], tickets: [{ id: "IDL-1", status: "merged", crew: [member("dev", "left")] }] },
  ];
  const count = headcount(apps, []);
  assert.deepEqual(count.roles.map((role) => [role.id, role.name, role.working]), [
    ["dev", "Development", 2],
    ["research", "Research", 2],
    ["design", "Design", 0],
    ["frontend", "Front end", 0],
    ["backend", "Back end", 0],
    ["qa", "QA", 0],
    ["review", "Review", 1],
    ["docs", "Documentation", 0],
    ["gates", "Auto check", 1],
    ["logistics", "Logistics", 1],
    ["sensors", "Sensors", 2],
  ]);
  assert.equal(count.total, 5);
  const on = Object.fromEntries(count.roles.map((role) => [role.id, role.tickets.map((ticket) => `${ticket.app}/${ticket.id}`)]));
  assert.deepEqual(on.dev, ["notes/NOT-1", "notes/NOT-2"]);
  assert.deepEqual(on.research, ["notes/NOT-1"]);
  assert.deepEqual(on.gates, ["notes/NOT-1"]);
  assert.deepEqual(on.logistics, ["notes/NOT-1", "notes/NOT-2"]);
  assert.deepEqual(on.sensors, []);
  assert.equal(Object.hasOwn(count, "idle"), false);
});

test("sensors and an idle orchestrator are not agents at work", () => {
  const count = headcount([{ name: "a", running: true, sensors: ["uptime", "errors"], tickets: [] }], []);
  assert.equal(count.total, 0);
});

test("sessions on other machines are reported as by hand and never added to a role", () => {
  const machines = [
    { name: "desk", online: true, working: 2, helpers: 1, sessions: [] },
    { name: "laptop", online: true, working: 0, helpers: 0, sessions: [] },
    { name: "old", online: false, working: 3, helpers: 0, sessions: [] },
  ];
  const count = headcount([], machines);
  assert.equal(count.total, 0);
  assert.deepEqual(count.byHand, { working: 2, helpers: 1, machines: [{ name: "desk", working: 2, helpers: 1 }] });
  assert.deepEqual(headcount([], []).byHand, { working: 0, helpers: 0, machines: [] });
});

test("sensors are the kinds a project's monitoring file sets up", () => {
  assert.deepEqual(sensorKinds({ found: false }), []);
  assert.deepEqual(sensorKinds({ found: true, broken: true }), []);
  assert.deepEqual(sensorKinds({ found: true, uptime: { url: "http://x", statusPage: "a" } }), ["uptime"]);
  assert.deepEqual(sensorKinds({ found: true, uptime: { url: "http://x" }, errors: { url: "http://y" } }), ["uptime", "errors"]);
  assert.deepEqual(sensorKinds({ found: true, uptime: {}, errors: "yes" }), []);
});

test("the history takes one sample per interval and keeps only the newest", () => {
  const history = createHistory({ everyMs: 30_000, keep: 3 });
  const count = (total) => ({ total, roles: [{ id: "dev", working: total }] });
  const start = Date.parse("2026-12-18T10:00:00.000Z");
  assert.equal(history.record(count(1), start), true);
  assert.equal(history.record(count(9), start + 29_000), false);
  assert.equal(history.record(count(2), start + 30_000), true);
  assert.equal(history.record(count(3), start + 60_000), true);
  assert.equal(history.record(count(4), start + 90_000), true);
  assert.deepEqual(history.list().map((sample) => [sample.at, sample.total, sample.roles.dev]), [
    ["2026-12-18T10:00:30.000Z", 2, 2],
    ["2026-12-18T10:01:00.000Z", 3, 3],
    ["2026-12-18T10:01:30.000Z", 4, 4],
  ]);
});

test("the server answers the headcount of a running project, with machines by hand and a history that grows slowly", async () => {
  const made = buildDemoHome(tempDir("mc-workforce-"));
  writeFileSync(made.monitoringFile, JSON.stringify({ uptime: { url: "http://127.0.0.1:1", statusPage: "learn" } }));
  const base = await serve({ home: made.home, claudeHome: made.claudeHome, token: "" });
  await fetch(`${base}/api/machines/desk`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(demoMachineReport()) });
  const first = await (await fetch(`${base}/api/workforce`)).json();
  const working = Object.fromEntries(first.roles.map((role) => [role.id, role.working]));
  assert.deepEqual(working, { dev: 1, research: 1, design: 1, frontend: 1, backend: 1, qa: 1, review: 1, docs: 0, gates: 1, logistics: 1, sensors: 1 });
  assert.equal(first.total, 7);
  assert.deepEqual(first.roles.find((role) => role.id === "review").tickets, [{ app: "learn-japanese", id: "LJA-14" }]);
  assert.deepEqual(first.roles.find((role) => role.id === "logistics").tickets.map((ticket) => ticket.id), ["LJA-7", "LJA-8", "LJA-9", "LJA-14"]);
  assert.deepEqual(first.byHand, { working: 2, helpers: 1, machines: [{ name: "desk", working: 2, helpers: 1 }] });
  assert.equal(first.history.length, 1);
  assert.equal(first.history[0].total, 7);
  assert.equal(first.history[0].roles.logistics, 1);
  const second = await (await fetch(`${base}/api/workforce`)).json();
  assert.equal(second.history.length, 1);

  const quick = await serve({ home: made.home, claudeHome: made.claudeHome, token: "", workforceSampleMs: 0 });
  await fetch(`${quick}/api/workforce`);
  assert.equal((await (await fetch(`${quick}/api/workforce`)).json()).history.length, 2);
});

test("the page is told about the disk only while it is under the limit", async () => {
  const home = tempDir("mc-disk-");
  const ask = async (free) => (await fetch(`${await serve({ home, claudeHome: "", minFreeGb: 10, freeGb: () => free })}/api/workforce`)).json();
  assert.match((await ask(4.26)).disk, /Only 4\.2 GB is free on the disk of the home folder, under the limit of 10 GB/);
  assert.equal("disk" in (await ask(10)), false);
});

test("the headcount is behind the access word like the rest, and an empty home counts nobody", async () => {
  const locked = await serve({ home: tempDir("mc-empty-"), claudeHome: "", token: "open-sesame" });
  assert.equal((await fetch(`${locked}/api/workforce`)).status, 401);
  const answer = await fetch(`${locked}/api/workforce`, { headers: { authorization: "Bearer open-sesame" } });
  assert.equal(answer.status, 200);
  const body = await answer.json();
  assert.equal(body.total, 0);
  assert.equal(body.roles.length, 11);
  assert.equal(body.roles.every((role) => role.working === 0), true);
});
