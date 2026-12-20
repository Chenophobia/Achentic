import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { listApps, overview, ticket, tickets } from "../lib/data.mjs";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function line(tool, input) {
  return JSON.stringify({ type: "assistant", timestamp: new Date().toISOString(), message: { role: "assistant", model: "claude-sonnet-5", content: [{ type: "tool_use", name: tool, input }] } });
}

test("tickets built at the same time all show as in progress, each with its own live action", async () => {
  const root = mkdtempSync(join(tmpdir(), "mc-parallel-"));
  const repo = join(root, "work/notes");
  const dir = join(root, "home/notes");
  const claudeHome = join(root, "claude");
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "tickets/ready/NOT-1.md"), "# One\n");
  writeFileSync(join(repo, "tickets/ready/NOT-2.md"), "# Two\n");
  writeFileSync(join(repo, "tickets/ready/NOT-3.md"), "# Three\n\nDepends on: NOT-1, NOT-2\n");
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "t");
  git(repo, "config", "user.email", "t@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  mkdirSync(join(dir, "lock"), { recursive: true });
  mkdirSync(join(dir, "logs"), { recursive: true });
  writeFileSync(join(dir, "lock/pid"), String(process.pid));
  writeFileSync(join(dir, "repo"), repo);
  const at = new Date().toISOString();
  writeFileSync(join(dir, "orchestrator.log"), [`${at} NOT-1 One: started: Project notes`, `${at} NOT-2 Two: started: Project notes`].join("\n"));
  for (const [id, command] of [["NOT-1", "npm test"], ["NOT-2", "npm run gates"]]) {
    const tree = join(dir, "worktrees", id);
    mkdirSync(tree, { recursive: true });
    const project = join(claudeHome, "projects", tree.replace(/[^a-zA-Z0-9]/g, "-"));
    mkdirSync(project, { recursive: true });
    writeFileSync(join(project, `sess-${id}.jsonl`), line("Bash", { command }));
    writeFileSync(join(dir, "logs", `${id}-builder-1.json`), JSON.stringify({ result: "ok", session_id: `sess-${id}` }));
  }
  writeFileSync(join(dir, "runs.jsonl"), JSON.stringify({ at, ticket: "NOT-2", role: "builder", attempt: 1, cwd: join(dir, "worktrees/NOT-2") }));

  const [app] = listApps(join(root, "home"));
  const list = tickets(app);
  assert.deepEqual(list.map((item) => [item.id, item.status]), [["NOT-1", "building"], ["NOT-2", "building"], ["NOT-3", "queued"]]);
  assert.deepEqual(list[2].waitsFor, ["NOT-1", "NOT-2"]);
  const [seen] = overview(join(root, "home"), claudeHome);
  assert.deepEqual(seen.now.map((now) => now.ticket), ["NOT-1", "NOT-2"]);
  assert.match(seen.now[0].action.text, /npm test/);
  assert.match(seen.now[1].action.text, /npm run gates/);
  const detail = await ticket(app, claudeHome, "NOT-2");
  assert.ok(detail.phases.Build.runs[0].activity);
});

test("a ticket's column follows the step really running: back with the builder when sent back, off the floor once it has passed", () => {
  const root = mkdtempSync(join(tmpdir(), "mc-stage-"));
  const repo = join(root, "work/notes");
  const dir = join(root, "home/notes");
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  for (const id of ["NOT-7", "NOT-8", "NOT-9"]) writeFileSync(join(repo, `tickets/ready/${id}.md`), `# ${id}\n`);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "t");
  git(repo, "config", "user.email", "t@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  mkdirSync(join(dir, "lock"), { recursive: true });
  writeFileSync(join(dir, "lock/pid"), String(process.pid));
  writeFileSync(join(dir, "repo"), repo);
  for (const id of ["NOT-7", "NOT-8", "NOT-9"]) mkdirSync(join(dir, "worktrees", id), { recursive: true });
  const at = new Date().toISOString();
  const steps = (id, ...texts) => [`${id} T: started: Project notes`, ...texts.map((text) => `${id} T: attempt ${text}`)].map((text) => `${at} ${text}`);
  writeFileSync(join(dir, "orchestrator.log"), [
    ...steps("NOT-7", "1 · building", "1 · branch checks passed", "1 · gates passed", "1 · check passed", "1 · verdict PASS+NOTES"),
    ...steps("NOT-8", "1 · building", "1 · branch checks passed", "1 · gates passed", "1 · check failed, sent back to the builder: Check (node tools/verify/drive.mjs all) exited 1:", "2 · building"),
    ...steps("NOT-9", "1 · building", "1 · branch checks passed", "1 · gates passed", "1 · check passed"),
  ].join("\n"));
  const app = listApps(join(root, "home"))[0];
  const seen = Object.fromEntries(tickets(app, join(root, "claude")).map((item) => [item.id, { status: item.status, phase: item.phase, working: item.crew.filter((member) => member.state === "working").map((member) => `${member.name}:${member.role}`) }]));
  assert.deepEqual(seen["NOT-7"], { status: "building", phase: 4, working: [] });
  assert.deepEqual(seen["NOT-8"], { status: "building", phase: 1, working: ["Builder:dev"] });
  assert.deepEqual(seen["NOT-9"], { status: "building", phase: 3, working: ["Verifier:review"] });
  const now = overview(join(root, "home"), join(root, "claude"))[0].now;
  assert.match(now.find((entry) => entry.ticket === "NOT-7").step, /^passed review; lands once/);
  assert.equal(now.find((entry) => entry.ticket === "NOT-8").step, "attempt 2 · building");
});

test("a ticket's publish field is the remembered branch, or undefined when it is off or unset", async () => {
  const root = mkdtempSync(join(tmpdir(), "mc-publish-"));
  const make = (name, config) => {
    const repo = join(root, "work", name);
    const dir = join(root, "home", name);
    mkdirSync(join(repo, "tickets/ready"), { recursive: true });
    writeFileSync(join(repo, "tickets/ready/PUB-1.md"), "# Publish\n");
    git(repo, "init", "-q", "-b", "main");
    git(repo, "config", "user.name", "t");
    git(repo, "config", "user.email", "t@localhost");
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "-m", "init");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "repo"), repo);
    writeFileSync(join(dir, "orchestrator.json"), JSON.stringify(config));
    writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: {}, days: {} }));
  };
  make("on", { base: "main", gates: "npm run gates", publish: "work" });
  make("off", { base: "main", gates: "npm run gates", publish: "off" });
  make("unset", { base: "main", gates: "npm run gates" });
  const apps = Object.fromEntries(listApps(join(root, "home")).map((app) => [app.name, app]));
  assert.equal((await ticket(apps.on, undefined, "PUB-1")).publish, "work");
  assert.equal((await ticket(apps.off, undefined, "PUB-1")).publish, undefined);
  assert.equal((await ticket(apps.unset, undefined, "PUB-1")).publish, undefined);
});
