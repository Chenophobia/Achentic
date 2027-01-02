import assert from "node:assert/strict";
import test from "node:test";
import { featureFinder } from "../src/features.mjs";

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
