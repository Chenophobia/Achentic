import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { previewFor } from "../lib/preview.mjs";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup() {
  const root = mkdtempSync(join(tmpdir(), "mc-preview-"));
  const repo = join(root, "repo");
  const dir = join(root, "home");
  mkdirSync(repo, { recursive: true });
  mkdirSync(dir, { recursive: true });
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "t");
  git(repo, "config", "user.email", "t@localhost");
  writeFileSync(join(repo, "a.txt"), "one\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  git(repo, "checkout", "-q", "-b", "agent/X-1");
  writeFileSync(join(repo, "a.txt"), "two\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "first");
  const firstCommit = git(repo, "rev-parse", "--short", "HEAD");
  writeFileSync(join(repo, "a.txt"), "three\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "second");
  const secondCommit = git(repo, "rev-parse", "--short", "HEAD");
  writeFileSync(join(dir, "preview.json"), JSON.stringify({ command: "true", port: 1 }));
  return { app: { dir, repo }, firstCommit, secondCommit };
}

function runRecorded(dir, commit) {
  writeFileSync(join(dir, "preview-running.json"), JSON.stringify({ ticket: "X-1", ref: "agent/X-1", commit, pid: process.pid, startedAt: new Date(0).toISOString() }));
}

test("a running preview at the ticket's current branch tip reports current: true", async () => {
  const { app, secondCommit } = setup();
  runRecorded(app.dir, secondCommit);
  const pv = await previewFor(app, "X-1", "agent/X-1");
  assert.equal(pv.commit, secondCommit);
  assert.equal(pv.current, true);
});

test("a running preview at an older commit than the branch's current tip reports current: false", async () => {
  const { app, firstCommit } = setup();
  runRecorded(app.dir, firstCommit);
  const pv = await previewFor(app, "X-1", "agent/X-1");
  assert.equal(pv.commit, firstCommit);
  assert.equal(pv.current, false);
});

test("a running preview matches a merge commit given as the expected ref", async () => {
  const { app, secondCommit } = setup();
  runRecorded(app.dir, secondCommit);
  const pv = await previewFor(app, "X-1", secondCommit);
  assert.equal(pv.current, true);
});

test("a running preview of a different ticket never reports current", async () => {
  const { app, secondCommit } = setup();
  runRecorded(app.dir, secondCommit);
  const pv = await previewFor(app, "OTHER-1", "agent/X-1");
  assert.equal(pv.showing, "X-1");
  assert.equal(pv.commit, undefined);
  assert.equal(pv.current, false);
});
