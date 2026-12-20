import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { overview, tickets } from "../lib/data.mjs";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function app(ready = {}) {
  const root = mkdtempSync(join(tmpdir(), "mc-run-state-"));
  const repo = join(root, "work/app");
  const dir = join(root, "home/app");
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  for (const [id, text] of Object.entries(ready)) writeFileSync(join(repo, "tickets/ready", `${id}.md`), text ?? `# ${id}\n`);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "t");
  git(repo, "config", "user.email", "t@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init", "--allow-empty");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "repo"), repo);
  return { home: join(root, "home"), dir, repo };
}

function state(dir, tickets) {
  writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets, days: {} }));
}

test("a project whose orchestrator holds the lock reads building, even with ready tickets and no waiting.json", () => {
  const { home, dir } = app({ "A-1": undefined });
  mkdirSync(join(dir, "lock"));
  writeFileSync(join(dir, "lock/pid"), String(process.pid));
  const [seen] = overview(home);
  assert.deepEqual(seen.run, { state: "building" });
});

test("waiting.json, with no lock held, reads waiting with its reason, since, until and tickets", () => {
  const { home, dir } = app({ "A-1": undefined });
  writeFileSync(join(dir, "waiting.json"), JSON.stringify({ reason: "daily cap", since: "2026-01-01T00:00:00.000Z", until: "2026-01-02T00:00:00.000Z", tickets: ["A-1"] }));
  const [seen] = overview(home);
  assert.deepEqual(seen.run, { state: "waiting", reason: "daily cap", since: "2026-01-01T00:00:00.000Z", until: "2026-01-02T00:00:00.000Z", tickets: ["A-1"] });
});

test("no lock, no waiting.json, and a ticket a run could start now reads stopped, with the count and the last run: line", () => {
  const { home, dir } = app({ "A-1": undefined, "A-2": undefined });
  state(dir, { "A-1": { status: "blocked", branch: "agent/A-1" } });
  writeFileSync(join(dir, "orchestrator.log"), ["2026-01-01T00:00:00.000Z A-1: blocked: gave up", "2026-01-01T00:05:00.000Z run: 1 blocked"].join("\n"));
  const [seen] = overview(home);
  assert.equal(seen.run.state, "stopped");
  assert.equal(seen.run.ready, 1, "only A-2 can start now; A-1 is blocked and needs a person");
  assert.equal(seen.run.endedAt, "2026-01-01T00:05:00.000Z");
  assert.equal(seen.run.endedReason, "1 blocked");
});

test("a ticket held back only by a ticket that is blocked does not count as work left", () => {
  const { home, dir } = app({ "A-1": "# A-1\n", "A-2": "# A-2\n\nDepends on: A-1\n" });
  state(dir, { "A-1": { status: "blocked", branch: "agent/A-1" } });
  const [seen] = overview(home);
  assert.equal(seen.run.state, "idle", "A-1 needs a person, A-2 waits on A-1, nothing a run could start now");
});

test("nothing ready and nothing paused reads idle", () => {
  const { home } = app({});
  const [seen] = overview(home);
  assert.deepEqual(seen.run, { state: "idle" });
});

test("a ticket resumed by the orchestrator in the future still counts toward stopped work, but once its time passes it is excluded until picked up again", () => {
  const { home, dir } = app({ "A-1": undefined, "A-2": undefined });
  state(dir, { "A-1": { status: "resume", branch: "agent/A-1", notBefore: "2999-01-01T00:00:00.000Z" } });
  const [seen] = overview(home);
  assert.equal(seen.run.state, "stopped");
  assert.equal(seen.run.ready, 1, "A-1 resumes far in the future, only A-2 is ready now");
});

test("a ticket paused at the account's limit shows as paused, not queued, with its continue time", () => {
  const { repo, dir } = app({ "A-1": undefined });
  state(dir, { "A-1": { status: "resume", branch: "agent/A-1", reason: "Claude usage limit reached|1700000000", notBefore: "2026-01-01T01:31:00.000Z" } });
  const [found] = tickets({ repo, dir });
  assert.equal(found.status, "paused");
  assert.equal(found.resumesAt, "2026-01-01T01:31:00.000Z");
});
