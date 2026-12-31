import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tempDir } from "../../../../orchestrator/test/temp.mjs";
import { buildDemoHome, demoMachineReport, keepFresh, startDemoTrackers } from "../../../../mission-control/test/support/demo-home.mjs";
import { put, use } from "../../../../mission-control/test/support/big-home.mjs";

const trees = { before: resolve(process.argv[2]), after: resolve(".") };
const root = tempDir("compare-");
const world = buildDemoHome(root);
const dir = join(world.home, "learn-japanese");
const repo = join(root, "work/learn-japanese");
const state = JSON.parse(readFileSync(join(dir, "state.json"), "utf8"));
state.tickets["LJA-10"] = { status: "resume", notBefore: new Date(Date.now() + 3_600_000).toISOString(), reason: "Claude usage limit, resets 11pm (Europe/Amsterdam)" };
writeFileSync(join(dir, "state.json"), JSON.stringify(state));
const run = (role, lens) => `${JSON.stringify({ at: new Date().toISOString(), ticket: "LJA-2", role, lens, attempt: 1, model: "opus", costUsd: 1 })}\n`;
appendFileSync(join(dir, "runs.jsonl"), run("researcher", "simple") + run("judge"));
put(join(repo, "docs/work/LJA-2/2-design/arena/decision.md"), "WINNER: simple\n");
put(join(repo, "docs/work/LJA-2/2-design/arena/simple.md"), "The simple shape.\n");
put(join(dir, "inbox/1-more-for-search.md"), "# More search\n\nAdd to: LJA-9\n");
const trackers = await startDemoTrackers(world.monitoringFile);
const fresh = keepFresh(world.claudeHome);

const began = Date.now();
const servers = {};
for (const [name, tree] of Object.entries(trees)) {
  const entry = join(tree, "mission-control/test/support/counted-server.mjs");
  const child = spawn(process.execPath, ["--import", entry, entry], { env: { ...process.env, ACHENTIC_HOME: world.home, CLAUDE_CONFIG_DIR: world.claudeHome, COUNT_FILE: join(root, `${name}.count`), ACHENTIC_GLITCHTIP_TOKEN: "" }, stdio: ["ignore", "pipe", "inherit"] });
  const port = await new Promise((done) => child.stdout.once("data", (chunk) => done(String(chunk).trim())));
  servers[name] = { child, base: `http://127.0.0.1:${port}` };
}

const ASKED = new Set(["checkedAt", "history", "startedAt", "seenAt", "free", "hash"]);
const undated = (key, item) => {
  if (key === "monitors") return item.map((monitor) => ({ ...monitor, since: undefined, sameSince: undefined }));
  return item?.text?.startsWith("This agent's own record was not found") ? { ...item, at: undefined } : item;
};
const plain = (value) => JSON.parse(JSON.stringify(value, undated), (key, item) => (ASKED.has(key) && !(key === "startedAt" && Date.parse(item) < began) ? undefined : item));
const statuses = new Set();
let compared = 0;

async function both(path, options) {
  const [before, after] = await Promise.all(Object.values(servers).map(async ({ base }) => {
    const response = await fetch(`${base}${path}`, options);
    const type = response.headers.get("content-type");
    return { status: response.status, type, body: type.includes("json") ? plain(await response.json()) : (await response.text()).replace(/@keyframes dpop\{.*$/m, "") };
  }));
  assert.deepEqual(after, before, path);
  compared += 1;
  return after.body;
}

async function everything() {
  await both("/api/machines/mac", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(demoMachineReport()) });
  const apps = await both("/api/overview");
  for (const path of ["/", "/icon.svg", "/nope", "/api/workforce", "/api/machines", "/api/recent", "/api/nope", "/api/apps/nope/tickets"]) await both(path);
  for (const app of apps) {
    const api = `/api/apps/${app.name}`;
    await both(`${api}/monitoring`);
    for (const ticket of await both(`${api}/tickets`)) {
      statuses.add(ticket.status);
      for (const path of ["", "/log", "/log?run=builder:1", "/log?run=verifier:1"]) await both(`${api}/tickets/${ticket.id}${path}`);
    }
  }
}

await everything();
await everything();
appendFileSync(join(dir, "orchestrator.log"), `${new Date().toISOString()} LJA-8 Kanji: attempt 1 · gates passed\n`);
appendFileSync(join(world.claudeHome, "projects", join(dir, "worktrees/LJA-7").replace(/[^a-zA-Z0-9]/g, "-"), "lja7-live.jsonl"), `${use("Bash", { command: "a new line" })}\n`);
await everything();
console.log(`${compared} answers equal. Ticket states seen: ${[...statuses].sort().join(", ")}`);
Object.values(servers).forEach(({ child }) => child.kill());
clearInterval(fresh);
trackers.close();
