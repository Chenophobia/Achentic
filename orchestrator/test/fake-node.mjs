import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const home = process.env.HOME ?? "";
const cfg = `${home}/.fake-node`;
mkdirSync(cfg, { recursive: true });
const log = `${cfg}/calls`;
const statePath = `${cfg}/state.json`;
const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : {};

const args = process.argv.slice(2);
const script = args[0] ?? "";
const sub = args[1] ?? "";

appendFileSync(log, `${JSON.stringify({ script, args, cwd: process.cwd(), env: process.env })}\n`);

function sleepMs(ms) {
  if (ms > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function nextStatus() {
  const list = Array.isArray(state.statusScript) ? state.statusScript : [];
  const counterPath = `${cfg}/status.n`;
  const index = existsSync(counterPath) ? Number(readFileSync(counterPath, "utf8")) : 0;
  writeFileSync(counterPath, String(index + 1));
  if (index < list.length) return list[index];
  return state.statusDefault ?? "ready: none";
}

if (script.endsWith("orchestrator.mjs")) {
  if (sub === "status") {
    process.stdout.write(`${nextStatus()}\n`);
  } else if (sub === "run") {
    sleepMs(state.runSleepMs ?? 50);
    if (state.runWrite) {
      const target = resolve(state.runWrite);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, "");
    }
    for (const path of state.runRemove ?? []) rmSync(resolve(path), { force: true });
    process.exit(state.runExit ?? 0);
  }
  process.exit(0);
}

process.exit(0);
