#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { leaveStray } from "./stray.mjs";
import { gitProgram } from "../lib/proc.mjs";

const GIT = gitProgram();
const planFile = process.env.FAKE_PLAN;
if (existsSync(`${planFile}.strays`)) {
  for (const pid of readFileSync(`${planFile}.strays`, "utf8").split("\n").filter(Boolean)) {
    try {
      process.kill(Number(pid), 0);
      appendFileSync(`${planFile}.seen`, `${pid}\n`);
    } catch {}
  }
}
const words = ["what", "why", "proof", "result"].map((word) => `LOG-${word.toUpperCase()}: ${word} of the fake`).join("\n");
const given = process.argv[process.argv.indexOf("-p") + 1] ?? "";
if (given.startsWith("Your answer did not hold the four lines")) {
  appendFileSync(`${planFile}.again`, `${JSON.stringify(process.argv.slice(2))}\n`);
  const said = existsSync(`${planFile}.again-answer`) ? readFileSync(`${planFile}.again-answer`, "utf8") : words;
  console.log(JSON.stringify({ result: said, session_id: "session-1", num_turns: 1, duration_ms: 1, total_cost_usd: 0.5 }));
  process.exit(0);
}
const whole = JSON.parse(readFileSync(planFile, "utf8"));
const args = process.argv.slice(2);
const prompt = args[args.indexOf("-p") + 1] ?? "";
const aboutWaits = prompt.startsWith("You check whether the tickets of a project really have to wait for each other.");
const branch = aboutWaits ? "waits" : execFileSync(GIT, ["branch", "--show-current"], { encoding: "utf8" }).trim();
const plan = Array.isArray(whole) ? whole : (whole[branch] ?? []);
const counter = Array.isArray(whole) ? `${planFile}.n` : `${planFile}.n.${branch.replace("/", "-")}`;
const matched = plan.find((entry) => entry.when !== undefined && new RegExp(entry.when).test(prompt));
const inOrder = aboutWaits ? [] : plan.filter((entry) => entry.when === undefined);
const index = existsSync(counter) ? Number(readFileSync(counter, "utf8")) : 0;
if (matched === undefined && !aboutWaits) writeFileSync(counter, String(index + 1));
appendFileSync(
  `${planFile}.${aboutWaits ? "waits" : "calls"}`,
  `${JSON.stringify(
    Array.isArray(whole)
      ? args
      : {
          branch,
          cwd: process.cwd(),
          port: process.env.PORT,
          claudeConfigDir: process.env.CLAUDE_CONFIG_DIR,
          achenticHome: process.env.ACHENTIC_HOME,
          mcToken: process.env.ACHENTIC_MC_TOKEN,
          ask: process.env.ACHENTIC_ASK,
          mcPort: process.env.ACHENTIC_MC_PORT,
          mcHost: process.env.ACHENTIC_MC_HOST,
          sonnet: process.env.ANTHROPIC_DEFAULT_SONNET_MODEL,
          opus: process.env.ANTHROPIC_DEFAULT_OPUS_MODEL,
          haiku: process.env.ANTHROPIC_DEFAULT_HAIKU_MODEL,
          effort: process.env.CLAUDE_CODE_EFFORT_LEVEL,
          args,
        },
  )}\n`,
);

writeFileSync(join(process.env.CLAUDE_CODE_TMPDIR, "left-behind"), "x");
appendFileSync(`${planFile}.folders`, `${process.env.CLAUDE_CODE_TMPDIR}\n`);

const step = matched ?? inOrder[index] ?? { result: "no step planned", error: true };
if (step.meet) {
  writeFileSync(`${planFile}.here.${process.pid}`, "");
  const others = () => readdirSync(dirname(planFile)).filter((name) => name.includes(".here.")).length;
  const end = Date.now() + 10_000;
  while (others() < step.meet && Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  if (others() < step.meet) step.error = true;
}
if (step.merge) {
  try {
    execFileSync(GIT, ["merge", "--no-edit", step.merge], { stdio: "ignore" });
  } catch {}
}
for (const [path, content] of Object.entries(step.write ?? {})) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}
for (const path of step.remove ?? []) rmSync(path);
if (step.leftover) {
  for (const deaf of step.leftover === "deaf too" ? ["", 'trap "" TERM; '] : [""]) {
    for (const cwd of [process.env.TMPDIR, process.cwd()]) execFileSync("sh", ["-c", `${deaf}sleep 300 >/dev/null 2>&1 & echo $! >> "$FAKE_PLAN.pids"`], { cwd, detached: true });
  }
}
for (const place of step.stray ?? []) await leaveStray(place === "temp" ? process.env.TMPDIR : process.cwd());
if (step.dropTemp) rmSync(process.env.TMPDIR, { recursive: true });
if (step.hungry) await (await import("./hungry.mjs")).hungry(step.hungry);
if (step.hang) await import("./hang.mjs");
if (step.nest) execFileSync(GIT, ["init", "-q", step.nest]);
if (step.snapshot) {
  const held = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null);
  const files = Object.fromEntries(["one.txt", "two.txt", "new/file.txt"].map((path) => [path, held(path)]));
  const commits = execFileSync(GIT, ["rev-list", "--count", "main..HEAD"], { encoding: "utf8" }).trim();
  writeFileSync(`${planFile}.snapshot`, JSON.stringify({ files, commits }));
}
if (step.requests) {
  mkdirSync(".verify-evidence", { recursive: true });
  step.requests.forEach((content, i) => {
    const n = i + 1;
    writeFileSync(".verify-evidence/check-request", content);
    const end = Date.now() + 10_000;
    while (!existsSync(`.verify-evidence/check-result-${n}.txt`) && Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  });
}
if (step.until) {
  const { file, has = "" } = typeof step.until === "string" ? { file: step.until } : step.until;
  const path = join(dirname(planFile), file);
  const seen = () => existsSync(path) && readFileSync(path, "utf8").includes(has);
  const end = Date.now() + 30_000;
  while (!seen() && Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
}
if (step.waitMs) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, step.waitMs);
if (step.rename) renameSync(...step.rename);
if (step.tries) {
  const { sandbox } = JSON.parse(args[args.indexOf("--settings") + 1]);
  const within = (path, roots) => roots.some((root) => path === root || path.startsWith(`${root}/`));
  const open = [process.cwd(), ...sandbox.filesystem.allowWrite];
  for (const path of step.tries) {
    const refused = !within(path, open) || within(path, sandbox.filesystem.denyWrite);
    if (!refused) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, "written\n");
    }
    appendFileSync(`${planFile}.tries`, `${JSON.stringify([path, refused ? "refused" : "written"])}\n`);
  }
}
if (step.theirs) {
  const [repo, path, content] = step.theirs;
  writeFileSync(join(repo, path), content);
  execFileSync("git", ["-C", repo, "add", "--", path]);
  execFileSync("git", ["-C", repo, "commit", "-q", "-m", "theirs"]);
}
if (step.commit && !step.noNotes) {
  const id = branch.replace("agent/", "");
  for (const note of ["2-design/design.md", "3-build/report.md"]) {
    mkdirSync(dirname(`docs/work/${id}/${note}`), { recursive: true });
    writeFileSync(`docs/work/${id}/${note}`, `# ${note}\n`);
  }
}
if (step.crash) process.kill(process.pid, "SIGKILL");
if (step.commit) {
  execFileSync(GIT, ["add", "-A"]);
  execFileSync(GIT, ["commit", "-q", "-m", `step ${index}`]);
}
for (const [path, content] of Object.entries(step.then?.write ?? {})) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}
console.log(
  JSON.stringify({
    result: prompt.includes("This ticket keeps a log") && !step.silent && !step.error ? `${step.result === undefined ? "done" : step.result}\n${words}` : step.result === undefined ? "done" : step.result,
    usage: step.usage,
    subtype: step.subtype,
    is_error: step.error === true,
    session_id: step.session === null ? undefined : (step.session ?? "session-1"),
    num_turns: 1,
    duration_ms: 1,
    total_cost_usd: 0,
    modelUsage: step.modelUsage,
  }),
);
