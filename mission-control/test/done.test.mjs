import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { listApps, overview } from "../lib/data.mjs";
import { loadPage } from "./support/dom.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function usd(value) {
  return `$${value.toFixed(2)}`;
}

test("a project's all-time total counts every run of every ticket and role, and a project with none gives zero", () => {
  const root = tempDir("mc-done-");
  const busy = join(root, "work/busy");
  const quiet = join(root, "work/quiet");
  for (const repo of [busy, quiet]) {
    mkdirSync(join(repo, "tickets/ready"), { recursive: true });
    git(repo, "init", "-q", "-b", "main");
    git(repo, "config", "user.name", "t");
    git(repo, "config", "user.email", "t@localhost");
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "-m", "init", "--allow-empty");
  }
  mkdirSync(join(root, "home/busy"), { recursive: true });
  writeFileSync(join(root, "home/busy/repo"), busy);
  writeFileSync(join(root, "home/busy/runs.jsonl"), [
    { at: new Date().toISOString(), ticket: "A-1", role: "builder", costUsd: 4 },
    { at: new Date().toISOString(), ticket: "A-1", role: "verifier", costUsd: 1.5 },
    { at: new Date().toISOString(), ticket: "A-2", role: "builder", costUsd: 2.25 },
  ].map((row) => JSON.stringify(row)).join("\n"));
  mkdirSync(join(root, "home/quiet"), { recursive: true });
  writeFileSync(join(root, "home/quiet/repo"), quiet);

  const apps = overview(join(root, "home"));
  assert.deepEqual(apps.find((app) => app.name === "busy").total, { runs: 3, usd: 7.75 });
  assert.deepEqual(apps.find((app) => app.name === "quiet").total, { runs: 0, usd: 0 });
  assert.equal(listApps(join(root, "home")).length, 2);
});

test("the last step of a ticket's story and a project's page say Done, never Maintain, and the page shows the all-time total", () => {
  const { sandbox, S } = loadPage();
  const storyHtml = sandbox.story({ status: "merged", phase: 5, phases: { Maintain: { sensors: [] } } });
  assert.match(storyHtml, />Done</);
  assert.doesNotMatch(storyHtml, /Maintain/);

  S.tickets = [{ app: "demo", status: "merged", phase: 5 }];
  const html = sandbox.projectBody({ name: "demo", release: { waiting: [] }, now: [], days: [], today: { usd: 0, runs: 0 }, week: { usd: 0, runs: 0 }, total: { usd: 12.5, runs: 3 } });
  assert.match(html, /Done 1/);
  assert.doesNotMatch(html, /Maintain/);
  assert.match(html, /Cost in total/);
  assert.ok(html.includes(usd(12.5)), "the project page shows the same all-time total mission control serves");
});
