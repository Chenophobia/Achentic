import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { projectFeatures, readFeatures, recordFeature, saveFeatures } from "../src/features.mjs";
import { createHub } from "../src/hub.mjs";
import { createPage } from "../src/server.mjs";

test("a waiting feature scan appears on the project and stays out of the ticket queue", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "achentic-feature-page-"));
  const hub = createHub({ home });
  hub.store.projects.value.words = { key: "W", ais: ["codex"] };
  hub.claim("helper", { ai: "codex", free: false });
  hub.findFeatures("words");
  const [scan] = hub.order();
  const ticket = hub.add({ project: "words", text: "A normal request" });
  const releases = { recordOf: () => ({ list: [], held: [] }), liveOf: () => undefined, busy: new Map(), also: new Map() };
  const page = createPage({ home, hub, door: { admits: async () => "owner" }, releases, copies: { states: {} } });
  t.after(() => {
    page.close();
    rmSync(home, { recursive: true, force: true });
  });
  const port = await page.listen(Number(process.env.PORT) || 0, "127.0.0.1");
  const url = `http://127.0.0.1:${port}`;
  const state = await (await fetch(`${url}/state?ticket=${scan.id}`)).json();
  assert.deepEqual(state.queue, [ticket.id]);
  assert.deepEqual(state.requests.map(({ id }) => id), [ticket.id]);
  assert.equal(state.ticket, undefined);
  assert.match(state.projects[0].finder.status, /Waiting for a computer/);
  assert.equal((await fetch(`${url}/request/${scan.id}`)).ok, false);
});

test("the hub only starts feature discovery on an allowed computer", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "achentic-feature-test-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const hub = createHub({ home });
  hub.store.projects.value.words = { key: "W", ais: ["codex"] };
  hub.store.projects.save();
  hub.claim("mac-mini", { ai: "claude" });
  hub.claim("helper", { ai: "codex", free: false });
  const live = { commit: "a".repeat(40), at: 100 };
  hub.findFeatures("words", live);
  hub.findFeatures("words");
  assert.equal(hub.order().length, 1);
  assert.equal(hub.claim("mac-mini", { ai: "claude", features: true }), undefined);
  const { request, project } = hub.claim("helper", { ai: "codex", features: true });
  const start = { request: request.id, claim: request.claim, kind: "finding", ai: "codex" };
  assert.equal((await hub.report("mac-mini", start)).order, "leave");
  let calls = 0;
  const scan = (started, ai = "codex") => readFeatures({
    project, ai: { kind: ai }, live: request.live, reported: request.reported, start: started,
    read: async (_home, _project, selected) => { assert.deepEqual(selected, live); return "example app code"; },
    ask: async (_ai, { prompt }) => {
      calls++;
      assert.match(prompt, /example app code/);
      return { ok: true, text: '[{"name":"Review cards","points":["Four answers"]}]' };
    },
  });
  await assert.rejects(scan(() => assert.fail("Wrong AI was cleared to start"), "claude"), /did not finish/);
  await assert.rejects(scan(async () => {
    hub.store.projects.value.words.ais = ["claude"];
    if ((await hub.report("helper", start)).order === "leave") throw new Error("Permission changed");
  }), /Permission changed/);
  assert.equal(calls, 0);
  hub.store.projects.value.words.ais = ["codex"];
  const outcome = await scan(async () => assert.equal((await hub.report("helper", start)).order, "go on"));
  const reopened = createHub({ home });
  reopened.claim("helper", { ai: "codex", features: true, active: [request.id] });
  assert.equal((await reopened.report("helper", start)).order, "leave");
  await reopened.report("helper", { ...start, kind: "checked", outcome });
  assert.equal(reopened.claim("helper", { ai: "codex", features: true }), undefined);
  assert.equal(reopened.order().length, 0);
  assert.equal(calls, 1);
  assert.equal(projectFeatures(reopened.store, "words", [], [], "1.0.0").features[0].name, "Review cards");
});

test("discovery preserves ticket history and the hive follows builds and rollbacks", async () => {
  const store = { features: { value: {}, save() {} } };
  const ticket = { id: "W-1", project: "words", status: "merged", mergedAt: 100, version: "2.0.0", feature: { name: "Review cards", point: "Choose an answer" } };
  recordFeature(store, ticket);
  const view = (tickets, held = [], live = "2.0.0") => projectFeatures(store, "words", tickets, held, live).features;
  assert.equal(view([ticket])[0].added, 100);
  saveFeatures(store, "words", 200, { rows: [{ name: "Review cards", points: ["Four answers"] }] });
  assert.equal(view([ticket])[0].added, 100);
  assert.equal(view([ticket])[0].state, "Live");

  const takenBack = { ...ticket, version: undefined };
  const building = { id: "W-2", project: "words", status: "working", feature: { name: "Export cards", point: "Download a CSV" } };
  const [review, exported] = view([takenBack, building], ["W-1"], "1.0.0");
  assert.equal(review.state, "Planned");
  assert.deepEqual(review.tickets, ["W-1"]);
  assert.deepEqual(review.points, []);
  assert.equal(review.added, undefined);
  assert.equal(exported.state, "Building");
  assert.deepEqual(exported.tickets, ["W-2"]);
  assert.deepEqual(exported.points, ["Download a CSV"]);
  assert.equal(exported.added, undefined);
  assert.equal(view([takenBack, { ...building, status: "dropped" }], ["W-1"], "1.0.0").length, 1);
});

test("taking back an update removes its discovered point from a still-live feature", async () => {
  const store = { features: { value: {}, save() {} } };
  const first = { id: "W-1", project: "words", status: "merged", mergedAt: 100, version: "1.0.0", feature: { name: "Review cards", point: "Choose an answer" } };
  const second = { ...first, id: "W-2", mergedAt: 200, version: "2.0.0", feature: { ...first.feature, point: "Hear the answer aloud" } };
  recordFeature(store, first);
  recordFeature(store, second);
  saveFeatures(store, "words", 300, { rows: [{ name: "Review cards", points: ["Four answers", "Hear the answer aloud."] }] });
  const view = (ticket, held, live) => projectFeatures(store, "words", [first, ticket], held, live).features[0];
  assert(view(second, [], "2.0.0").points.includes(second.feature.point));
  const after = view({ ...second, version: undefined }, ["W-2"], "1.0.0");
  assert.equal(after.state, "Live");
  assert.deepEqual(after.tickets, ["W-1", "W-2"]);
  assert.deepEqual(after.points, ["Four answers", "Choose an answer"]);
  assert(view({ ...second, version: "2.1.0" }, [], "2.1.0").points.includes(second.feature.point));
});
