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

test("a ticket paused at the account's limit shows as paused, not queued, with its continue time, while its wait is still ahead", () => {
  const { repo, dir } = app({ "A-1": undefined });
  const nowMs = Date.parse("2026-01-01T01:00:00.000Z");
  state(dir, { "A-1": { status: "resume", branch: "agent/A-1", reason: "Claude usage limit reached|1700000000", notBefore: "2026-01-01T01:31:00.000Z" } });
  const [found] = tickets({ repo, dir }, undefined, nowMs);
  assert.equal(found.status, "paused");
  assert.equal(found.resumesAt, "2026-01-01T01:31:00.000Z");
});

test("a ticket a limit paused reads queued, not paused, once its wait time has passed, and carries no limit message", () => {
  const { repo, dir } = app({ "A-1": undefined });
  const nowMs = Date.parse("2026-01-01T02:00:00.000Z");
  state(dir, { "A-1": { status: "resume", branch: "agent/A-1", reason: "Claude usage limit reached|1700000000", notBefore: "2026-01-01T01:31:00.000Z" } });
  const [found] = tickets({ repo, dir }, undefined, nowMs);
  assert.equal(found.status, "queued");
  assert.equal(found.reason, undefined, "the past limit message does not carry over once the ticket is back in the queue");
  assert.equal(found.resumesAt, undefined, "no time that is already past is shown as when it continues");
});

test("a limit-expired ticket reads queued whether or not a run is currently active", () => {
  const { repo, dir } = app({ "A-1": undefined, "A-2": undefined });
  const nowMs = Date.parse("2026-01-01T02:00:00.000Z");
  state(dir, { "A-1": { status: "resume", branch: "agent/A-1", reason: "Claude usage limit reached|1700000000", notBefore: "2026-01-01T01:31:00.000Z" } });
  const [idle] = tickets({ repo, dir }, undefined, nowMs);
  assert.equal(idle.status, "queued");

  mkdirSync(join(dir, "lock"));
  writeFileSync(join(dir, "lock/pid"), String(process.pid));
  mkdirSync(join(dir, "worktrees/A-2"), { recursive: true });
  const [stillQueued] = tickets({ repo, dir }, undefined, nowMs);
  assert.equal(stillQueued.status, "queued", "A-1 is not the ticket a run holds the place for, so it still reads queued, not paused");
});

test("a ticket sent back to continue its earlier work reads queued, not paused, and carries that it continues its earlier work", () => {
  const { repo, dir } = app({ "A-1": undefined });
  state(dir, { "A-1": { status: "resume", branch: "agent/A-1", reason: "Sent back to the builder on the same branch" } });
  const [found] = tickets({ repo, dir });
  assert.equal(found.status, "queued");
  assert.equal(found.resumesAt, undefined);
  assert.equal(found.reason, "Sent back to the builder on the same branch");
});

test("a ticket whose wait time is still ahead reads paused; a reset further off than the retry shows both times", () => {
  const { repo, dir } = app({ "A-1": undefined });
  const nowMs = Date.parse("2026-12-19T20:00:00-05:00");
  const reason = "The builder stopped at the account's limit: You've hit your weekly limit · resets 11:45pm (America/New_York)";
  const notBefore = new Date(nowMs + 30 * 60_000).toISOString();
  state(dir, { "A-1": { status: "resume", branch: "agent/A-1", reason, notBefore } });
  const [found] = tickets({ repo, dir }, undefined, nowMs);
  assert.equal(found.status, "paused");
  assert.equal(found.resumesAt, notBefore);
  assert.equal(found.heldUntil, "2026-12-20T04:46:00.000Z");
});

test("a ticket whose named reset falls inside the retry window shows one time, not two", () => {
  const { repo, dir } = app({ "A-1": undefined });
  const nowMs = Date.parse("2026-12-19T22:26:00Z");
  const reason = "The builder stopped at the account's limit: You've hit your session limit · resets 1:30am (Europe/Lisbon)";
  state(dir, { "A-1": { status: "resume", branch: "agent/A-1", reason, notBefore: "2026-12-20T01:31:00.000Z" } });
  const [found] = tickets({ repo, dir }, undefined, nowMs);
  assert.equal(found.status, "paused");
  assert.equal(found.heldUntil, undefined, "the named reset and the retry land at the same minute, so there is only one time to show");
});
