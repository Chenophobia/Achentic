import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { repoRoot } from "./scripts-harness.mjs";

const list = (...topic) => execFileSync("sh", ["scripts/gates.sh", "list", ...topic], { cwd: repoRoot, encoding: "utf8" }).split("\n").filter(Boolean);

test("the topics GitHub runs hold every test file exactly once", () => {
  const topics = [...readFileSync(join(repoRoot, ".github/workflows/ci.yml"), "utf8").matchAll(/- topic: (\S+)/g)].map((match) => match[1]);
  const all = ["orchestrator", "sensors", "intake", "mission-control"].flatMap((part) => readdirSync(join(repoRoot, part, "test")).filter((file) => file.endsWith(".test.mjs")).map((file) => `${part}/test/${file}`));
  assert.deepEqual(topics.flatMap((topic) => list(topic)).sort(), all.sort());
  assert.deepEqual(list().sort(), all);
});
