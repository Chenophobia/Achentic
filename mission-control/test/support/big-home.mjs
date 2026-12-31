import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { withEntries } from "../../../sensors/lib/log.mjs";

const AT = "2026-11-23T10:00:00.000Z";

export function put(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

export function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

export function commit(repo, message) {
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "--allow-empty", "-m", message);
}

export function use(name, input, extra = "") {
  return JSON.stringify({ type: "assistant", timestamp: AT, message: { role: "assistant", model: "claude-sonnet-5-6", content: [{ type: "tool_use", name, input }, { type: "text", text: `Now ${name}. ${extra}` }] } });
}

export function sessionFile(claudeHome, cwd, session) {
  return join(claudeHome, "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"), `${session}.jsonl`);
}

export function bigHome(root, merged) {
  const home = join(root, "home");
  const claudeHome = join(root, "claude");
  const repo = join(root, "work/big");
  const dir = join(home, "big");
  const ids = Array.from({ length: merged }, (_, index) => `BIG-${index + 1}`);
  put(join(repo, "docs/ADR.md"), withEntries(undefined, ids.map((id, index) => ({ id, title: `Done ${id}`, date: "2026-11-23", change: "new", pr: index % 2 ? index : undefined, sentence: "It works.", decided: [] }))));
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "t");
  git(repo, "config", "user.email", "t@localhost");
  git(repo, "config", "commit.gpgsign", "false");
  git(repo, "remote", "add", "origin", "git@github.com:demo/big.git");
  commit(repo, "init");
  put(join(dir, "repo"), repo);
  put(join(dir, "orchestrator.json"), JSON.stringify({ base: "main" }));
  put(join(dir, "state.json"), JSON.stringify({ tickets: Object.fromEntries(ids.map((id) => [id, { status: "merged" }])), days: {} }));
  put(join(dir, "runs.jsonl"), ids.map((id) => `${JSON.stringify({ at: AT, ticket: id, role: "builder", attempt: 1, model: "sonnet", costUsd: 1 })}\n`).join(""));
  put(join(dir, "orchestrator.log"), ids.map((id) => `${AT} ${id} Done: merged (PASS)\n`).join(""));
  for (const id of ids) {
    put(join(dir, "logs", `${id}-builder-1.json`), JSON.stringify({ result: "Built.", session_id: `s-${id}` }));
    put(sessionFile(claudeHome, repo, `s-${id}`), `${use("Bash", { command: "npm test" })}\n`);
  }
  return { home, claudeHome, repo, dir };
}

export function running(world, id, bytes) {
  const tree = join(world.dir, "worktrees", id);
  mkdirSync(tree, { recursive: true });
  put(join(world.repo, "tickets/ready", `${id}.md`), `# Running ${id}\n`);
  commit(world.repo, id);
  put(join(world.dir, "lock/pid"), String(process.pid));
  appendFileSync(join(world.dir, "orchestrator.log"), `${AT} ${id} Running: started: Branch agent/${id}\n`);
  appendFileSync(join(world.dir, "runs.jsonl"), `${JSON.stringify({ at: AT, ticket: id, role: "builder", attempt: 1, model: "sonnet", cwd: tree })}\n`);
  put(join(world.dir, "logs", `${id}-builder-1.json`), JSON.stringify({ session_id: "live" }));
  const record = sessionFile(world.claudeHome, tree, "live");
  const rows = [use("Agent", { description: "Explore it", subagent_type: "Explore" }), use("Skill", { skill: "architect" })];
  const filler = "x".repeat(2000);
  for (let size = 0, n = 0; size < bytes; n += 1) {
    rows.push(use("Edit", { file_path: `${tree}/src/file-${n % 50}.mjs` }, filler));
    size += rows.at(-1).length;
  }
  put(record, `${rows.join("\n")}\n`);
  return record;
}
