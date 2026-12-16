#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const planFile = process.env.FAKE_PLAN;
const whole = JSON.parse(readFileSync(planFile, "utf8"));
const branch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();
const plan = Array.isArray(whole) ? whole : (whole[branch] ?? []);
const counter = Array.isArray(whole) ? `${planFile}.n` : `${planFile}.n.${branch.replace("/", "-")}`;
const index = existsSync(counter) ? Number(readFileSync(counter, "utf8")) : 0;
writeFileSync(counter, String(index + 1));
appendFileSync(`${planFile}.calls`, `${JSON.stringify(Array.isArray(whole) ? process.argv.slice(2) : { branch, cwd: process.cwd(), port: process.env.PORT, args: process.argv.slice(2) })}\n`);

const step = plan[index] ?? { result: "no step planned", error: true };
if (step.meet) {
  writeFileSync(`${planFile}.here.${branch.replace("/", "-")}`, "");
  const others = () => readdirSync(dirname(planFile)).filter((name) => name.includes(".here.")).length;
  const end = Date.now() + 10_000;
  while (others() < step.meet && Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  if (others() < step.meet) step.error = true;
}
if (step.merge) {
  try {
    execFileSync("git", ["merge", "--no-edit", step.merge], { stdio: "ignore" });
  } catch {}
}
for (const [path, content] of Object.entries(step.write ?? {})) writeFileSync(path, content);
for (const path of step.remove ?? []) rmSync(path);
if (step.commit && !step.noNotes) {
  const id = branch.replace("agent/", "");
  for (const note of ["2-design/design.md", "3-build/report.md"]) {
    mkdirSync(dirname(`docs/work/${id}/${note}`), { recursive: true });
    writeFileSync(`docs/work/${id}/${note}`, `# ${note}\n`);
  }
}
if (step.commit) {
  execFileSync("git", ["add", "-A"]);
  execFileSync("git", ["commit", "-q", "-m", `step ${index}`]);
}
console.log(
  JSON.stringify({
    result: step.result === undefined ? "done" : step.result,
    subtype: step.subtype,
    is_error: step.error === true,
    session_id: "session-1",
    num_turns: 1,
    duration_ms: 1,
    total_cost_usd: 0,
  }),
);
