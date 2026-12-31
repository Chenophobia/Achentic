import assert from "node:assert/strict";
import { test } from "node:test";
import { modelWords, modelsOf, shortNames } from "../lib/models.mjs";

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

test("the model that was asked for is the run's own, even when a helper's model cost more", () => {
  const dearHelper = ["claude-opus-5-6[1m]", "claude-sonnet-5-6"];
  for (const asked of ["sonnet", "sonnet[1m]", "claude-sonnet-5-6"]) assert.equal(modelWords(dearHelper, asked), "Sonnet 5.6, helpers on Opus 5.6", asked);
  assert.equal(modelWords(["claude-haiku-4-5", "claude-opus-4-8", "claude-sonnet-5"], "opus"), "Opus 4.8, helpers on Haiku 4.5, Sonnet 5");
  assert.equal(modelWords(["claude-opus-5-6", "claude-sonnet-5-6"], "some-other-alias"), "Opus 5.6, helpers on Sonnet 5.6");
});

test("an empty model setting is shown as the repository's model, not as the machine's own", () => {
  const lines = shortNames({ ANTHROPIC_DEFAULT_SONNET_MODEL: "", ANTHROPIC_DEFAULT_OPUS_MODEL: "claude-opus-9" });
  assert.deepEqual(lines, ["sonnet: claude-sonnet-5-6 (from the repository)", "opus: claude-opus-9 (from this machine)", "haiku: claude-haiku-5-5 (from the repository)"]);
});

test("the models of a run are listed by what they cost, largest first", () => {
  assert.deepEqual(modelsOf({ cheap: { costUSD: 0.1 }, unpriced: {}, dear: { costUSD: 3 } }), ["dear", "cheap", "unpriced"]);
  assert.deepEqual(modelsOf(undefined), []);
  assert.deepEqual(modelsOf(null), []);
});
