import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { composeEntry, parseLog, withEntries } from "../../sensors/lib/log.mjs";
import { featureBoard } from "../lib/features.mjs";
import { tempDir } from "./temp.mjs";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "../orchestrator.mjs");

function put(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

const ticket = (title, lines) => `# ${title}\n\nIn one sentence: You get ${title}.\n${lines}\n`;

function world({ versioned = false } = {}) {
  const base = tempDir("features-");
  const repo = join(base, "app");
  const root = join(base, "home");
  const home = join(root, "app");
  const running = join(base, "running");
  mkdirSync(home, { recursive: true });
  mkdirSync(repo);
  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" } }).trim();
  git("init", "-q", "-b", "main");
  git("config", "user.name", "t");
  git("config", "user.email", "t@localhost");
  const commit = (message) => {
    git("add", "-A");
    git("commit", "-q", "--allow-empty", "-m", message);
    return git("rev-parse", "HEAD");
  };
  commit("init");
  if (versioned) {
    put(join(home, "development.json"), JSON.stringify({ command: "true", port: 1, data: join(base, "data") }));
    put(join(home, "live.json"), JSON.stringify({ commit: ["cat", running], deploy: ["true"] }));
  }
  const file = (id) => join(repo, "tickets/ready", `${id}.md`);
  const plan = (id, lines) => put(file(id), ticket(id, lines));
  const states = {};
  const state = (id, status) => {
    states[id] = { status };
    put(join(home, "state.json"), JSON.stringify({ tickets: states }));
  };
  const merge = (id, lines, date = "2026-12-26") => {
    const entry = composeEntry({ id, ticket: ticket(id, lines), date, pr: 1 });
    const log = join(repo, "docs/ADR.md");
    put(log, withEntries(existsSync(log) ? readFileSync(log, "utf8") : undefined, [entry]));
    execFileSync("rm", ["-f", file(id)]);
    return commit(`${id}: thing (#1)`);
  };
  const live = async (sha, tag) => {
    if (tag) git("tag", tag, sha);
    writeFileSync(running, `${sha}\n`);
    writeFileSync(join(home, "live.json"), `${JSON.stringify({ commit: ["cat", running], deploy: ["true"], name: sha })}\n`);
  };
  const board = async () => (await featureBoard(repo, home)).features;
  const line = async (name) => (await board()).find((one) => one.name === name);
  return { base, repo, root, home, commit, plan, state, merge, live, board, line };
}

const summary = ({ state, since, finished, total }) => [state, since, finished, total];

test("a feature goes from planned to being built, to the test copy, to live since its version, and back", async () => {
  const w = world({ versioned: true });
  const before = w.commit("before");
  await w.live(before, "v1.0.0");
  w.plan("AP-1", "Feature: Export\nChange: new");
  assert.deepEqual(summary(await w.line("Export")), ["planned", undefined, 0, 1]);

  w.state("AP-1", "building");
  assert.deepEqual(summary(await w.line("Export")), ["being built", undefined, 0, 1]);

  const merged = w.merge("AP-1", "Feature: Export\nChange: new");
  w.state("AP-1", "merged");
  assert.deepEqual(summary(await w.line("Export")), ["on the test copy", undefined, 1, 1]);

  await w.live(merged, "v1.1.0");
  assert.deepEqual(summary(await w.line("Export")), ["live", "1.1.0", 1, 1]);

  await w.live(before);
  assert.deepEqual(summary(await w.line("Export")), ["on the test copy", undefined, 1, 1]);
});

test("several tickets give one line, and a fix makes no new line and keeps a live feature live", async () => {
  const w = world();
  w.merge("AP-1", "Feature: Export\nChange: new");
  w.merge("AP-2", "Feature: export\nChange: new");
  w.plan("AP-3", "Feature: Export\nChange: fixed");
  const board = await w.board();
  assert.equal(board.length, 1);
  assert.deepEqual(summary(board[0]), ["live", undefined, 2, 3]);
  assert.deepEqual(board[0].tickets.map((one) => [one.id, one.state]), [["AP-1", "live"], ["AP-2", "live"], ["AP-3", "planned"]]);
});

test("a removed feature leaves the list, and the decision log says when and why", async () => {
  const w = world();
  put(join(w.home, "features.md"), "- Export\n- Search (the old one)\n");
  w.merge("AP-1", "Feature: Export\nChange: new");
  w.plan("AP-2", "Removes feature: Export\nChange: improved");
  assert.deepEqual((await w.board()).map((one) => one.name), ["Export", "Search (the old one)"]);

  w.merge("AP-2", "Removes feature: Export\nChange: improved", "2026-12-30");
  assert.deepEqual((await w.board()).map((one) => one.name), ["Search (the old one)"]);
  const entry = parseLog(readFileSync(join(w.repo, "docs/ADR.md"), "utf8")).entries.find((one) => one.id === "AP-2");
  assert.deepEqual([entry.date, entry.sentence, entry.more], ["2026-12-30", "You get AP-2.", "Removes feature: Export"]);

  w.plan("AP-3", "Feature: Export\nChange: new");
  assert.deepEqual(summary(await w.line("Export")), ["planned", undefined, 0, 1]);
});

test("a listed feature that was there before stays live, and one whose only tickets were cancelled goes", async () => {
  const w = world();
  put(join(w.home, "features.md"), "- Export\n- Cards (XX-9)\n- Sync (AP-2)\n");
  w.plan("AP-1", "Feature: Export\nChange: new");
  w.plan("AP-2", "Feature: Sync\nChange: new");
  w.plan("AP-3", "Feature: Cards\nChange: fixed");
  w.state("AP-2", "rejected");
  assert.deepEqual((await w.board()).map((one) => [one.name, one.state]), [["Export", "live"], ["Cards", "live"]]);
});

test("a ticket without a feature stands under no feature named, last, and a rejected one is left out", async () => {
  const w = world();
  w.plan("AP-1", "Change: new");
  w.plan("AP-2", "Feature: Export");
  w.plan("AP-3", "Feature: Gone");
  w.state("AP-3", "rejected");
  const board = await w.board();
  assert.deepEqual(board.map((one) => one.name), ["Export", "no feature named"]);
  assert.deepEqual([board[1].state, board[1].total, board[1].tickets[0].id], [undefined, 1, "AP-1"]);
});

test("features --draft writes a draft outside the repository, and only the accepted, corrected list is used", async () => {
  const w = world();
  w.merge("AP-1", "Change: new");
  const claude = join(w.base, "claude");
  const answer = JSON.stringify({ type: "result", result: "Here:\n- Review cards\n- Streak (AP-1)\n", session_id: "s", num_turns: 1 });
  writeFileSync(claude, `#!/usr/bin/env node\nconsole.log(${JSON.stringify(answer)});\n`);
  chmodSync(claude, 0o755);
  const cli = (...args) =>
    new Promise((resolve) => {
      execFile(process.execPath, [CLI, "features", ...args, "--repo", w.repo], { env: { ...process.env, ACHENTIC_HOME: w.root, ACHENTIC_CLAUDE_BIN: claude } }, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr }));
    });
  const draft = join(w.home, "features-draft.md");

  assert.match((await cli("--accept")).stderr, /There is no draft/);
  const drafted = await cli("--draft");
  assert.equal(drafted.code, 0, drafted.stderr);
  assert.match(readFileSync(draft, "utf8"), /^- Review cards\n- Streak \(AP-1\)$/m);
  assert.equal(execFileSync("git", ["status", "--porcelain"], { cwd: w.repo, encoding: "utf8" }), "");

  const waiting = await cli();
  assert.match(waiting.stdout, /A draft waits in .*features-draft\.md/);
  assert.doesNotMatch(waiting.stdout, /Review cards/);

  writeFileSync(draft, readFileSync(draft, "utf8").replace("Streak", "Count the streak"));
  assert.equal((await cli("--accept")).code, 0);
  const shown = await cli();
  assert.equal(shown.stdout, "Review cards: live\nCount the streak: live · 1 of 1 finished · AP-1\n");
});
