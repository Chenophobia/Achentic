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

for (const [name, dates] of [["on later dates", ["2026-12-26", "2026-12-27", "2026-12-30"]], ["on one date", ["2026-12-26", "2026-12-26", "2026-12-26"]]]) {
  test(`a removal takes what was merged before it, whatever the ticket numbers, ${name}`, async () => {
    const w = world();
    w.merge("AP-1", "Feature: Export\nChange: new", dates[0]);
    w.plan("AP-5", "Removes feature: Export");
    w.merge("AP-6", "Feature: Export\nChange: fixed", dates[1]);
    w.merge("AP-5", "Removes feature: Export", dates[2]);
    assert.deepEqual(await w.board(), []);
  });
}

test("a removal leaves a ticket that is still open", async () => {
  const w = world();
  w.merge("AP-7", "Feature: Search\nChange: new");
  w.plan("AP-8", "Feature: Search\nChange: new");
  w.merge("AP-9", "Removes feature: Search");
  assert.deepEqual((await w.board()).map((one) => [one.name, one.state, one.total]), [["Search", "planned", 1]]);
});

test("a ticket that names its feature no feature named counts as unnamed", async () => {
  const w = world();
  w.plan("AP-1", "Change: new");
  w.plan("AP-2", "Feature: No feature named");
  assert.deepEqual((await w.board()).map((one) => [one.name, one.total]), [["no feature named", 2]]);
});

function withCli(w) {
  const claude = join(w.base, "claude");
  const started = join(w.base, "started");
  const answer = JSON.stringify({ type: "result", result: "- Review cards\n", session_id: "s", num_turns: 1 });
  writeFileSync(claude, `#!/usr/bin/env node\nrequire("node:fs").appendFileSync(${JSON.stringify(started)}, "x");\nconsole.log(${JSON.stringify(answer)});\n`);
  chmodSync(claude, 0o755);
  const cli = (...args) =>
    new Promise((resolve) => {
      execFile(process.execPath, [CLI, "features", ...args, "--repo", w.repo], { env: { ...process.env, ACHENTIC_HOME: w.root, ACHENTIC_CLAUDE_BIN: claude } }, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr }));
    });
  return { cli, runs: () => (existsSync(started) ? readFileSync(started, "utf8").length : 0) };
}

test("features --draft never writes over a corrected draft or an accepted list, and starts no agent to try", async () => {
  const w = world();
  const { cli, runs } = withCli(w);
  const draft = join(w.home, "features-draft.md");
  const accepted = join(w.home, "features.md");
  assert.equal((await cli("--draft")).code, 0);
  writeFileSync(draft, readFileSync(draft, "utf8").replace("Review cards", "Cards"));
  const corrected = readFileSync(draft, "utf8");

  const again = await cli("--draft");
  assert.notEqual(again.code, 0);
  assert.match(again.stderr, /features-draft\.md already exists/);
  assert.equal(readFileSync(draft, "utf8"), corrected);

  assert.equal((await cli("--accept")).code, 0);
  const list = readFileSync(accepted, "utf8");
  assert.doesNotMatch(list, /It is a draft: nothing uses it/);
  const late = await cli("--draft");
  assert.notEqual(late.code, 0);
  assert.match(late.stderr, /features\.md already exists/);
  assert.equal(readFileSync(accepted, "utf8"), list);
  assert.equal(existsSync(draft), false);
  assert.equal(runs(), 1);

  writeFileSync(draft, "- Other\n");
  const over = await cli("--accept");
  assert.notEqual(over.code, 0);
  assert.match(over.stderr, /features\.md already exists/);
  assert.equal(readFileSync(accepted, "utf8"), list);
  assert.equal(readFileSync(draft, "utf8"), "- Other\n");
});

test("features with an unknown argument prints the usage and fails", async () => {
  const { cli } = withCli(world());
  const wrong = await cli("--nonsense");
  assert.notEqual(wrong.code, 0);
  assert.match(wrong.stderr, /usage: orchestrator\.mjs/);
});

const names = async (w) => (await w.board()).map((one) => [one.name, one.state, one.tickets.map((t) => t.id).join()]);

test("a ticket that brings one feature and removes the one it replaces leaves the old one alone until it is merged", async () => {
  const w = world();
  w.merge("AP-1", "Feature: Old search\nChange: new");
  w.plan("AP-2", "Feature: Smart search\nRemoves feature: Old search\nChange: new");
  assert.deepEqual(await names(w), [["Old search", "live", "AP-1"], ["Smart search", "planned", "AP-2"]]);
  w.merge("AP-2", "Feature: Smart search\nRemoves feature: Old search\nChange: new");
  assert.deepEqual(await names(w), [["Smart search", "live", "AP-2"]]);
  w.plan("AP-3", "Feature: Smart search\nChange: fixed");
  assert.deepEqual(await names(w), [["Smart search", "live", "AP-2,AP-3"]]);
});

test("one old ticket named by two listed features stands at both", async () => {
  const w = world();
  w.merge("AP-1", "Change: new");
  put(join(w.home, "features.md"), "- Import cards (AP-1)\n- Export cards (AP-1)\n- Login\n");
  assert.deepEqual(await names(w), [["Import cards", "live", "AP-1"], ["Export cards", "live", "AP-1"], ["Login", "live", ""]]);
});

test("a feature the owner renamed in the list keeps its ticket", async () => {
  const w = world();
  w.merge("AP-1", "Feature: Export\nChange: new");
  put(join(w.home, "features.md"), "- Card export (AP-1)\n");
  assert.deepEqual(await names(w), [["Card export", "live", "AP-1"]]);
});

test("features --draft --accept together prints the usage and accepts nothing", async () => {
  const w = world();
  const { cli } = withCli(w);
  const draft = join(w.home, "features-draft.md");
  writeFileSync(draft, "- Cards\n");
  const both = await cli("--draft", "--accept");
  assert.notEqual(both.code, 0);
  assert.match(both.stderr, /usage: orchestrator\.mjs/);
  assert.equal(existsSync(draft), true);
  assert.equal(existsSync(join(w.home, "features.md")), false);
});
