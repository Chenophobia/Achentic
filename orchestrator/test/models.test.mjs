import assert from "node:assert/strict";
import { test } from "node:test";
import { modelWords, modelsOf } from "../lib/models.mjs";

test("a model's exact name becomes the words the owner reads", () => {
  const words = {
    "claude-sonnet-5-6": "Sonnet 5.6",
    "claude-opus-5-6": "Opus 5.6",
    "claude-opus-4-8": "Opus 4.8",
    "claude-sonnet-5": "Sonnet 5",
    "claude-haiku-4-5-20251001": "Haiku 4.5",
    "claude-sonnet-4-20250514": "Sonnet 4",
    "claude-fable-5-2": "Fable 5.2",
    "claude-opus-5-6[1m]": "Opus 5.6",
    "some-other-model": "some-other-model",
  };
  for (const [name, expected] of Object.entries(words)) assert.equal(modelWords([name]), expected);
});

test("further models of a run are named as its helpers' models, and the large-context marker makes no second one", () => {
  assert.equal(modelWords(["claude-sonnet-5-6", "claude-opus-5-6[1m]"]), "Sonnet 5.6, helpers on Opus 5.6");
  assert.equal(modelWords(["claude-sonnet-5-6", "claude-opus-5-6", "claude-haiku-4-5"]), "Sonnet 5.6, helpers on Opus 5.6, Haiku 4.5");
  assert.equal(modelWords(["claude-opus-5-6", "claude-opus-5-6[1m]"]), "Opus 5.6");
  assert.equal(modelWords(["<synthetic>", "claude-opus-5-6"]), "Opus 5.6");
  assert.equal(modelWords([]), undefined);
  assert.equal(modelWords(undefined), undefined);
});

test("the models of a run are listed by what they cost, largest first", () => {
  assert.deepEqual(modelsOf({ cheap: { costUSD: 0.1 }, unpriced: {}, dear: { costUSD: 3 } }), ["dear", "cheap", "unpriced"]);
  assert.deepEqual(modelsOf(undefined), []);
  assert.deepEqual(modelsOf(null), []);
});
