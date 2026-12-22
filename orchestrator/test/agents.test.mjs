import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPrompt, verdictPrompt } from "../lib/agents.mjs";

const RUN_ENDS_WORDS = [
  /ends with your last message/,
  /stopped/,
  /in the foreground/,
  /never end a turn to wait for a completion notification/i,
];

test("the builder's instructions say the run ends with its last message", () => {
  const text = buildPrompt({ ticket: "tickets/ready/001-thing.md", branch: "agent/001-thing", design: "d.md", report: "r.md" });
  for (const words of RUN_ENDS_WORDS) assert.match(text, words);
});

test("the reviewer's instructions say the same", () => {
  const text = verdictPrompt("tickets/ready/001-thing.md", "agent/001-thing", "main");
  for (const words of RUN_ENDS_WORDS) assert.match(text, words);
});
