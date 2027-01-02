#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync, writeSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const folder = process.env.FAKE_AGENTS;
const args = process.argv.slice(2);
const after = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const role = after("--permission-mode") === "dontAsk" ? "checker" : "builder";
const session = after("--resume") ?? after("--session-id");
const prompt = readFileSync(0, "utf8");
const id = basename(process.cwd());
const file = join(folder, `${id}.json`);
const plan = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
const used = join(folder, `${id}-${role}.count`);
const turn = existsSync(used) ? Number(readFileSync(used, "utf8")) : 0;
writeFileSync(used, String(turn + 1));
const { env = {} } = JSON.parse(readFileSync(after("--settings"), "utf8"));
const commandLimits = [env.BASH_DEFAULT_TIMEOUT_MS, env.BASH_MAX_TIMEOUT_MS, env.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS];
appendFileSync(join(folder, "calls.jsonl"), `${JSON.stringify({ id, role, turn, session, resumed: args.includes("--resume"), prompt, pid: process.pid, at: Date.now(), tools: after("--tools"), commandLimits, secrets: Object.keys(process.env).filter((name) => /TOKEN|KEY|WEBHOOK|ACHENTIC_HUB/.test(name)) })}\n`);
const git = (...words) => execFileSync("git", words, { encoding: "utf8" });
const end = (result, more = {}) => {
  writeSync(1, `${JSON.stringify({ type: "result", session_id: session, result, usage: { input_tokens: 10, output_tokens: 5 }, total_cost_usd: 0.01, ...more })}\n`);
  process.exit(more.is_error ? 1 : 0);
};

const steps = plan[role] ?? [];
const step = steps[Math.min(turn, steps.length - 1)] ?? {};
for (const path of step.remove ?? []) if (existsSync(path)) unlinkSync(path);
for (const [path, text] of Object.entries(step.write ?? {})) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
if (role === "builder") {
  if (step.saveFiles) writeFileSync(join(process.env.TEMP, "save-files.txt"), step.saveFiles.join("\n"));
  if (step.stage?.length) git("add", "--", ...step.stage);
  if (step.commit !== false && git("status", "--porcelain")) {
    if (!step.stage) git("add", "-A");
    git("commit", "-qm", "work");
  }
}
if (step.child) {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { detached: true, stdio: "ignore" });
  child.unref();
  writeFileSync(join(folder, `${id}.child`), String(child.pid));
}
if (step.waitFor) {
  writeFileSync(join(folder, `${id}.waits`), String(process.pid));
  while (!existsSync(join(folder, step.waitFor))) await new Promise((resolve) => setTimeout(resolve, 20));
}
if (step.fail) end(step.fail, { is_error: true });
if (role === "checker") end(`CHECKED: tried it\nREMARKS: none\nTLDR: ${step.tldr ?? ""}\nVERDICT: ${step.verdict ?? "PASS"}\nPROBLEM: ${step.problem ?? ""}`);
end(`TITLE: ${step.title ?? "A change"}\nKIND: new\nTLDR: ${step.tldr ?? ""}\nDONE: it is done\nNOT CHECKED: nothing`);
