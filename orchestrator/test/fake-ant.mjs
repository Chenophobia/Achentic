#!/usr/bin/env node
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const planFile = join(dir, "plan.json");
const plan = { answer: "It works.\nHEADLINE: All is well", stop: "end_turn", status: "idle", cost: "7", ...(existsSync(planFile) && JSON.parse(readFileSync(planFile, "utf8"))) };
const args = process.argv.slice(2);
const step = args[0] === "apply" ? "apply" : args[1];
const input = step === "create" ? JSON.parse(readFileSync(0, "utf8")) : undefined;
appendFileSync(join(dir, "calls.jsonl"), `${JSON.stringify({ step, args, input, env: process.env, pid: process.pid })}\n`);

if (plan.fail === step || (step === "apply" && args.includes(plan.refuses))) {
  console.error(plan.stderr ?? "it went wrong");
  process.exit(1);
}
if (plan.die === step) process.kill(process.pid, "SIGKILL");
if (plan.hang === step)await new Promise((resolve) => setTimeout(resolve, 600_000));
if (step === "apply") {
  const lock = existsSync("lock.json") ? JSON.parse(readFileSync("lock.json", "utf8")) : { resources: {} };
  for (const file of args.filter((arg) => /\.(md|yaml)$/.test(arg))) lock.resources[file] = { id: `id-of-${file}` };
  writeFileSync("lock.json", JSON.stringify(lock));
}
if (step === "create") console.log(JSON.stringify({ id: "sesn_1", status: "running" }));
if (step === "retrieve") console.log(JSON.stringify({ id: "sesn_1", status: plan.status, usage: { list_cost: { amount: plan.cost, currency: "USD" } } }));
if (step === "list" && args.includes("session.status_idle") && plan.stop) console.log(JSON.stringify({ type: "session.status_idle", stop_reason: { type: plan.stop } }, null, 2));
if (step === "list" && args.includes("agent.message") && plan.answer) console.log(JSON.stringify({ type: "agent.message", content: [{ type: "text", text: plan.answer }] }, null, 2));
