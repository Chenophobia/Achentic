#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { passing } from "./passing.mjs";

const atWork = process.env.FAKE_AT_WORK ?? join(dirname(process.env.FAKE_PLAN), "at-work");
const hook = join(dirname(fileURLToPath(import.meta.url)), "../lib/helper-hook.mjs");
const prompt = process.argv[process.argv.indexOf("-p") + 1];
const branch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();
const mark = (name) => join(atWork, `${name}-${process.pid}`);
const nap = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function ask(event, extra) {
  return execFileSync(process.execPath, [hook], { input: JSON.stringify({ hook_event_name: event, tool_use_id: "call-1", ...extra }), encoding: "utf8" });
}

mkdirSync(atWork, { recursive: true });
writeFileSync(mark("agent"), "");
const builder = !prompt.includes("independent verifier");
if (builder) {
  const refused = ask("PreToolUse").includes("deny");
  if (!refused) writeFileSync(mark("helper"), "");
  await nap(Number(process.env.FAKE_BUILD_MS ?? 1500));
  if (!refused) {
    rmSync(mark("helper"), { force: true });
    ask("PostToolUse", { tool_response: {} });
  }
  const id = branch.replace("agent/", "");
  for (const note of ["2-design/design.md", "3-build/report.md"]) {
    mkdirSync(dirname(`docs/work/${id}/${note}`), { recursive: true });
    writeFileSync(`docs/work/${id}/${note}`, "note\n");
  }
  if (!existsSync(`${id}.txt`)) writeFileSync(`${id}.txt`, "done\n");
  execFileSync("git", ["add", "-A"]);
  execFileSync("git", ["commit", "-q", "-m", id]);
} else {
  await nap(Number(process.env.FAKE_CHECK_MS ?? 500));
}
rmSync(mark("agent"), { force: true });
console.log(JSON.stringify({ result: builder ? "done" : passing("fine"), session_id: "session-1", num_turns: 1, duration_ms: 1, total_cost_usd: 0 }));
