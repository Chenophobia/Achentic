import assert from "node:assert/strict";
import test from "node:test";
import { featureFinder, projectFeatures, recordFeature } from "../src/features.mjs";

test("the feature finder cannot read an app for an AI that may not build it", async () => {
  let reads = 0;
  const finder = featureFinder({
    store: { features: { value: {} } },
    project: (id) => ({ id, ais: ["claude"] }),
    ai: { kind: "codex" },
    liveOf: () => undefined,
    read: async () => { reads++; return ""; },
    ask: async () => { throw new Error("An AI was called"); },
  });
  await assert.rejects(finder.find("words"), /needs an allowed/);
  assert.equal(reads, 0);
});

test("discovery preserves ticket history and the hive follows builds and rollbacks", async () => {
  const store = { features: { value: {}, save() {} } };
  const ticket = { id: "W-1", project: "words", status: "merged", mergedAt: 100, version: "2.0.0", feature: { name: "Review cards", point: "Choose an answer" } };
  recordFeature(store, ticket);
  const finder = featureFinder({
    store,
    project: (id) => ({ id, ais: ["codex"] }),
    ai: { kind: "codex" },
    liveOf: () => ({ version: "2.0.0", at: 200 }),
    read: async () => "",
    ask: async () => ({ ok: true, text: '[{"name":"Review cards","points":["Four answers"],"connections":[]}]' }),
  });
  const view = (tickets, held = [], live = "2.0.0") => projectFeatures(store, "words", tickets, held, live).features;
  assert.equal(view([ticket])[0].added, 100);
  await finder.find("words");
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
  const finder = featureFinder({
    store,
    project: (id) => ({ id, ais: ["codex"] }),
    ai: { kind: "codex" },
    liveOf: () => ({ version: "2.0.0", at: 300 }),
    read: async () => "",
    ask: async () => ({ ok: true, text: '[{"name":"Review cards","points":["Four answers","Hear the answer aloud."],"connections":[]}]' }),
  });
  await finder.find("words");
  const view = (ticket, held, live) => projectFeatures(store, "words", [first, ticket], held, live).features[0];
  assert(view(second, [], "2.0.0").points.includes(second.feature.point));
  const after = view({ ...second, version: undefined }, ["W-2"], "1.0.0");
  assert.equal(after.state, "Live");
  assert.deepEqual(after.tickets, ["W-1", "W-2"]);
  assert.deepEqual(after.points, ["Four answers", "Choose an answer"]);
  assert(view({ ...second, version: "2.1.0" }, [], "2.1.0").points.includes(second.feature.point));
});
