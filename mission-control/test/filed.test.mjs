import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { tempDir } from "../../orchestrator/test/temp.mjs";
import { askFiled, levelFiled } from "../../orchestrator/lib/filed.mjs";
import { filedRecord, nextId } from "../../sensors/lib/tickets.mjs";
import { ticket, tickets } from "../lib/data.mjs";
import { createMissionControl, startWatcher } from "../server.mjs";
import { watchFiled } from "../lib/watcher.mjs";
import { loadPage } from "./support/dom.mjs";

const fakeGh = join(dirname(fileURLToPath(import.meta.url)), "../../orchestrator/test/fake-gh.mjs");

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

function put(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function identity(repo) {
  for (const [key, value] of [["user.name", "t"], ["user.email", "t@localhost"], ["commit.gpgsign", "false"]]) git(repo, "config", key, value);
}

function setup({ remote = "git@github.com:me/app" } = {}) {
  const root = tempDir("filed-");
  const bare = join(root, "origin.git");
  const author = join(root, "author");
  const repo = join(root, "ach");
  const home = join(root, "home");
  const dir = join(home, "ach");
  git(root, "init", "-q", "--bare", "-b", "main", bare);
  git(root, "clone", "-q", bare, author);
  identity(author);
  put(join(author, "tickets/ready/ACH-1.md"), "# First\n");
  git(author, "add", "-A");
  git(author, "commit", "-q", "-m", "init");
  git(author, "push", "-q", "origin", "HEAD:main");
  git(root, "clone", "-q", bare, repo);
  identity(repo);
  git(repo, "config", `url.${bare}.insteadOf`, remote);
  git(repo, "remote", "set-url", "origin", remote);
  put(join(dir, "repo"), repo);
  const gh = join(root, "gh");
  mkdirSync(gh);
  process.env.FAKE_GH = gh;
  const pulls = [];
  const contents = {};
  const save = () => {
    put(join(gh, "prs.json"), JSON.stringify(pulls));
    put(join(gh, "contents.json"), JSON.stringify(contents));
  };
  save();
  const app = { name: "ach", dir, repo, title: "ach" };
  const project = { repo, home: dir, ghBin: fakeGh, base: "main" };
  return {
    root, home, dir, repo, gh, app, project,
    open(number, id, title = `Ticket ${id}`, extra = {}) {
      const path = `tickets/ready/${id}.md`;
      const oid = String(number).repeat(40);
      contents[`${oid}:${path}`] = `# ${title}\n\n## Goal\nText of pull request ${number}.\n`;
      pulls.push({ number, state: "OPEN", url: `https://github.test/me/app/pull/${number}`, baseRefName: "main", headRefOid: oid, files: [{ path, additions: 4, deletions: 0 }], ...extra });
      save();
    },
    merge(number) {
      const pull = pulls.find((one) => one.number === number);
      const { path } = pull.files[0];
      put(join(author, path), contents[`${pull.headRefOid}:${path}`]);
      git(author, "add", "-A");
      git(author, "commit", "-q", "-m", `merge ${number}`);
      git(author, "push", "-q", "origin", "HEAD:main");
      Object.assign(pull, { state: "MERGED", mergeCommit: { oid: git(author, "rev-parse", "HEAD") } });
      save();
    },
    close(number) {
      pulls.find((one) => one.number === number).state = "CLOSED";
      save();
    },
    down: (on) => (on ? put(join(gh, "down"), "") : rmSync(join(gh, "down"), { force: true })),
    ask: () => askFiled(project, { everyMs: 0 }),
    board: () => tickets(app).filter((one) => one.id !== "ACH-1"),
    asked: () => (existsSync(join(gh, "calls")) ? readFileSync(join(gh, "calls"), "utf8").split("\n").filter((line) => line.includes('"pr list')).length : 0),
  };
}

async function until(check) {
  const end = Date.now() + 20_000;
  while (!check()) {
    assert.ok(Date.now() < end, "it did not happen within 20 seconds");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

async function serve(world, extra = {}) {
  const server = createMissionControl({ home: world.home, claudeHome: join(world.root, "claude"), token: "", ...extra });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const get = async (path) => (await fetch(`http://127.0.0.1:${server.address().port}${path}`)).json();
  return { get, close: () => server.close() };
}

test("an opened pull request puts its ticket on the board, with its text, and the inbox counts past it", async () => {
  const world = setup();
  world.open(7, "ACH-5", "Filed far away");
  await world.ask();
  const [card] = world.board();
  assert.deepEqual([card.id, card.number, card.title, card.status, card.phase, card.pr.url], ["ACH-5", 5, "Filed far away", "proposed", 0, "https://github.test/me/app/pull/7"]);
  const detail = await ticket(world.app, join(world.root, "claude"), "ACH-5");
  assert.match(detail.phases.Plan.text, /Text of pull request 7/);
  assert.equal(nextId(world.repo), "ACH-6");
  put(join(world.dir, "inbox/idea.md"), "# An idea\n");
  assert.equal(world.board()[0].forecastId, "ACH-6");
});

test("a merged pull request leaves one queued card all the time, and the copy gets the ticket without a run", async () => {
  const world = setup();
  world.open(7, "ACH-2");
  await world.ask();
  world.merge(7);
  await world.ask();
  assert.deepEqual(world.board().map((one) => [one.id, one.status]), [["ACH-2", "queued"]]);
  await levelFiled(world.project);
  assert.ok(existsSync(join(world.repo, "tickets/ready/ACH-2.md")));
  assert.deepEqual(world.board().map((one) => [one.id, one.status]), [["ACH-2", "queued"]]);
  await world.ask();
  assert.deepEqual(filedRecord(world.repo).tickets, []);
  assert.deepEqual(world.board().map((one) => [one.id, one.status]), [["ACH-2", "queued"]]);
});

test("the watcher does the levelling by itself, and a copy that only shows leaves the ticket copy alone", async () => {
  for (const viewOnly of [false, true]) {
    const world = setup();
    world.open(7, "ACH-2");
    world.merge(7);
    const before = git(world.repo, "rev-parse", "HEAD");
    const stop = watchFiled({ home: world.home, ghBin: fakeGh, viewOnly }, 50);
    await until(() => (viewOnly ? world.asked() > 2 : existsSync(join(world.repo, "tickets/ready/ACH-2.md"))));
    stop();
    assert.equal(git(world.repo, "rev-parse", "HEAD") === before, viewOnly);
    assert.deepEqual(world.board().map((one) => [one.id, one.status]), [["ACH-2", "queued"]]);
  }
});

test("a pull request closed without merging takes its ticket off the board", async () => {
  const world = setup();
  world.open(7, "ACH-2");
  await world.ask();
  world.close(7);
  await world.ask();
  assert.deepEqual(world.board(), []);
});

test("two open pull requests filing one number are both said, on the cards and under Needs you", async () => {
  const world = setup();
  world.open(7, "ACH-2", "One");
  world.open(8, "ACH-2", "Other");
  await world.ask();
  const cards = world.board();
  assert.deepEqual(cards.map((one) => [one.id, one.forecastId, one.number, one.twice]), [["ACH-2", "ACH-2", 2, [8]], ["ACH-2.pr8", "ACH-2", 2, [7]]]);
  const page = loadPage({ hash: "#ach/queue" });
  page.S.apps = [{ name: "ach", now: [], run: { state: "idle" } }];
  page.S.tickets = cards.map((one) => ({ ...one, app: "ach" }));
  assert.equal(page.sandbox.needs().filter((one) => one.k === "twice").length, 2);
});

test("a pull request filing a number that another ticket already has is shown and said", async () => {
  const world = setup();
  world.open(7, "ACH-1", "A second first");
  await world.ask();
  assert.deepEqual(world.board().map((one) => [one.id, one.number, one.twice]), [["ACH-1.pr7", 1, []]]);
});

test("a ticket that cannot be brought into the copy is said, and the copy is left as it was", async () => {
  const world = setup();
  put(join(world.repo, "tickets/ready/ACH-2.md"), "# Filed here\n");
  git(world.repo, "add", "-A");
  git(world.repo, "commit", "-q", "-m", "local");
  const before = git(world.repo, "rev-parse", "HEAD");
  world.open(7, "ACH-2", "Filed far away");
  world.merge(7);
  await world.ask();
  await levelFiled(world.project);
  assert.equal(git(world.repo, "rev-parse", "HEAD"), before);
  const server = await serve(world);
  assert.match((await server.get("/api/workforce")).ask, /cannot be brought into the ticket copy, because it conflicts with main/);
  server.close();
});

test("a merged ticket that cannot be fetched is said", async () => {
  const world = setup();
  world.open(7, "ACH-2");
  world.merge(7);
  await world.ask();
  git(world.repo, "config", "--unset", `url.${join(world.root, "origin.git")}.insteadOf`);
  git(world.repo, "config", "url./nowhere.insteadOf", "git@github.com:me/app");
  await levelFiled(world.project);
  assert.equal(filedRecord(world.repo).stuck, "it cannot be fetched from GitHub");
});

test("a fork's pull request files nothing", async () => {
  const world = setup();
  world.open(7, "ACH-999", "From a stranger", { isCrossRepository: true });
  await world.ask();
  assert.deepEqual(world.board(), []);
  assert.equal(nextId(world.repo), "ACH-2");
});

test("when GitHub cannot be reached the board keeps what it has and says tickets may be missing", async () => {
  const world = setup();
  world.open(7, "ACH-2");
  await world.ask();
  world.down(true);
  await world.ask();
  assert.deepEqual(world.board().map((one) => one.id), ["ACH-2"]);
  const server = await serve(world);
  assert.match((await server.get("/api/workforce")).ask, /ach: GitHub cannot be reached, so tickets filed by pull request may be missing/);
  world.down(false);
  await world.ask();
  assert.equal((await server.get("/api/workforce")).ask, undefined);
  server.close();
});

test("ten pages asking do not ask GitHub, which is asked once a minute", async () => {
  const world = setup();
  world.open(7, "ACH-2");
  const stop = watchFiled({ home: world.home, ghBin: fakeGh });
  const server = await serve(world);
  await until(() => filedRecord(world.repo).tickets.length === 1);
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (const path of ["/api/overview", "/api/workforce", "/api/apps/ach/tickets", "/api/apps/ach/tickets/ACH-2"]) await server.get(path);
  }));
  await new Promise((resolve) => setTimeout(resolve, 1500));
  assert.equal(world.asked(), 1);
  assert.equal(await askFiled(world.project, { now: filedRecord(world.repo).askedAt + 59_000 }), false);
  assert.equal(await askFiled(world.project, { now: filedRecord(world.repo).askedAt + 60_000 }), true);
  stop();
  server.close();
});

test("the server's own thread stays free while the watcher waits for git", async () => {
  const world = setup();
  world.open(7, "ACH-2");
  world.merge(7);
  const slow = join(world.root, "slow");
  const asking = join(world.root, "asking");
  const real = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
  put(join(slow, "git"), `#!/bin/sh\nif [ "$1" = merge-base ]; then : > "${asking}"; sleep 5; fi\nexec "${real}" "$@"\n`);
  chmodSync(join(slow, "git"), 0o755);
  const path = process.env.PATH;
  process.env.PATH = `${slow}:${path}`;
  const started = Date.now();
  const watcher = startWatcher({ home: world.home, ghBin: fakeGh, viewOnly: true });
  process.env.PATH = path;
  await until(() => existsSync(asking));
  assert.ok(Date.now() - started < 4000, "git held up the server's thread");
  await watcher.terminate();
});

function run(world) {
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("ACHENTIC_")));
  const env = { ...inherited, ACHENTIC_HOME: world.home, ACHENTIC_GH_BIN: fakeGh, ACHENTIC_MERGE: "pr", ACHENTIC_MIN_FREE_GB: "1000000" };
  execFileSync(process.execPath, [join(dirname(fakeGh), "../orchestrator.mjs"), "run", "--repo", world.repo], { env, stdio: "ignore" });
}

test("a run brings a merged filing into the copy before it builds, and numbers the inbox past an open one", async () => {
  const merged = setup();
  merged.open(7, "ACH-2");
  await merged.ask();
  merged.merge(7);
  run(merged);
  assert.ok(existsSync(join(merged.repo, "tickets/ready/ACH-2.md")));

  const open = setup();
  open.open(8, "ACH-2");
  put(join(open.dir, "inbox/idea.md"), "# An idea\n");
  run(open);
  assert.ok(existsSync(join(open.repo, "tickets/ready/ACH-3.md")));
});

test("a project that is not on GitHub is never asked about", async () => {
  const world = setup({ remote: "git@example.com:me/app" });
  world.open(7, "ACH-2");
  assert.equal(await world.ask(), false);
  assert.equal(world.asked(), 0);
  assert.deepEqual(world.board(), []);
});
