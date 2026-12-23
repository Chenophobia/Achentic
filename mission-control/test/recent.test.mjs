import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { tickets } from "../lib/data.mjs";
import { finished } from "../lib/recent.mjs";
import { createMissionControl } from "../server.mjs";
import { openState } from "../../orchestrator/lib/state.mjs";
import { tidy } from "../../orchestrator/lib/tidy.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

const ORIGIN = "https://github.com/someone/shop";
let shop;
let server;
let url;

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function put(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function newWorld() {
  const root = tempDir("recent-");
  return { root, home: join(root, "home") };
}

function addApp({ root, home }, name, { files, state = {}, origin }) {
  const repo = join(root, "work", name);
  const dir = join(home, name);
  for (const [file, text] of Object.entries(files)) put(join(repo, file), text);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  if (origin) git(repo, "remote", "add", "origin", origin);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  put(join(dir, "repo"), repo);
  put(join(dir, "state.json"), JSON.stringify({ tickets: state, days: {} }));
  return { repo, dir };
}

function verdict(id) {
  return `docs/work/${id}/4-test/verdict.md`;
}

function land(repo, id, at, subject) {
  put(join(repo, verdict(id)), "VERDICT: PASS\n");
  git(repo, "add", "-A");
  process.env.GIT_COMMITTER_DATE = at;
  git(repo, "commit", "-q", "-m", subject);
  delete process.env.GIT_COMMITTER_DATE;
}

async function get(path) {
  const res = await fetch(url + path, { headers: { authorization: "Bearer word" } });
  return { status: res.status, body: await res.json() };
}

before(async () => {
  const world = newWorld();
  shop = addApp(world, "shop", {
    origin: `${ORIGIN}.git`,
    files: Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`tickets/ready/S-${index + 1}.md`, `# Shop ${index + 1}\n\nIn one sentence: You can buy thing ${index + 1}.\n`])),
    state: { "S-11": { status: "blocked", reason: "red" } },
  });
  for (let day = 1; day <= 10; day += 1) land(shop.repo, `S-${day}`, `2026-12-${String(day + 9).padStart(2, "0")}T10:00:00+01:00`, `S-${day}: Shop ${day} (#${day + 100})`);
  git(shop.repo, "tag", "v2.1.0");
  addApp(world, "notes", {
    files: { "tickets/ready/N-1.md": "# Bigger buttons\n\n## Goal\nThe buttons are bigger. They were small.\n" },
    state: { "N-1": { status: "merged", updatedAt: "2026-12-18T09:30:00.000Z", pr: { number: 7, url: "https://github.com/someone/notes/pull/7" } } },
  });
  put(join(world.home, "alerts.seen.json"), JSON.stringify({ versions: { notes: { waiting: [{ version: "1.4.0", tickets: [{ id: "N-1" }] }] } } }));
  server = createMissionControl({ home: world.home, claudeHome: join(world.root, "claude"), token: "word" });
  server.keepAliveTimeout = 0;
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test("the ten tickets finished last come newest first over all projects, with sentence, version and pull request", async () => {
  const { status, body } = await get("/api/recent");
  assert.equal(status, 200);
  assert.deepEqual(body.map((item) => item.id), ["S-10", "N-1", "S-9", "S-8", "S-7", "S-6", "S-5", "S-4", "S-3", "S-2"]);
  assert.deepEqual(body.slice(0, 3), [
    { project: "shop", id: "S-10", title: "Shop 10", sentence: "You can buy thing 10.", at: "2026-12-19T09:00:00.000Z", version: "2.1.0", url: `${ORIGIN}/pull/110` },
    { project: "notes", id: "N-1", title: "Bigger buttons", sentence: "The buttons are bigger.", at: "2026-12-18T09:30:00.000Z", version: "1.4.0", url: "https://github.com/someone/notes/pull/7" },
    { project: "shop", id: "S-9", title: "Shop 9", sentence: "You can buy thing 9.", at: "2026-12-18T09:00:00.000Z", url: `${ORIGIN}/pull/109` },
  ]);
});

test("the list asks for the access word like the other addresses", async () => {
  assert.equal((await fetch(`${url}/api/recent`)).status, 401);
});

test("a ticket merged with only its decision log entry left is finished at the time of its merge", async () => {
  const entry = (id, date, title, sentence, pr) => `## ${id}: ${title}\n\nMerged: ${date} · Version: fix · Pull request: #${pr}\n\n${sentence}\n`;
  git(shop.repo, "rm", "-q", "tickets/ready/S-12.md", "tickets/ready/S-10.md", verdict("S-10"));
  put(join(shop.repo, "docs/ADR.md"), `# Decision log\n\n${entry("S-12", "2026-12-20", "Shop twelve", "You can pay later.", 120)}\n${entry("S-10", "2026-12-19", "Shop ten", "You can buy ten.", 110)}`);
  git(shop.repo, "add", "-A");
  process.env.GIT_COMMITTER_DATE = "2026-12-20T15:00:00+01:00";
  git(shop.repo, "commit", "-q", "-m", "S-12: Shop twelve (#120)");
  delete process.env.GIT_COMMITTER_DATE;
  const { body } = await get("/api/recent");
  assert.deepEqual(body.slice(0, 3), [
    { project: "shop", id: "S-12", title: "Shop twelve", sentence: "You can pay later.", at: "2026-12-20T14:00:00.000Z", url: `${ORIGIN}/pull/120` },
    { project: "shop", id: "S-10", title: "Shop ten", sentence: "You can buy ten.", at: "2026-12-19T09:00:00.000Z", version: "2.1.0", url: `${ORIGIN}/pull/110` },
    { project: "notes", id: "N-1", title: "Bigger buttons", sentence: "The buttons are bigger.", at: "2026-12-18T09:30:00.000Z", version: "1.4.0", url: "https://github.com/someone/notes/pull/7" },
  ]);
});

test("the wall and the finished list give a merged ticket the same pull request address", () => {
  const own = newWorld();
  const log = (...entries) => `# Decision log\n\n${entries.map(([id, pr]) => `## ${id}: ${id}\n\nMerged: 2026-12-22${pr ? ` · Pull request: #${pr}` : ""}\n\nDone.\n`).join("\n")}`;
  const apps = [
    addApp(own, "hub", { origin: "git@github.com:someone/hub.git", files: { "docs/ADR.md": log(["H-1", 7], ["H-2"]) }, state: { "H-2": { status: "merged", pr: { number: 7 } } } }),
    addApp(own, "lab", { origin: "https://gitlab.example/someone/lab.git", files: { "docs/ADR.md": log(["L-1", 7]) } }),
  ];
  const address = `https://github.com/someone/hub/pull/7`;
  const wall = apps.flatMap((app) => tickets({ ...app, name: basename(app.dir) }).map((item) => [item.id, item.pr?.url]));
  const recent = finished(own.home).map((item) => [item.id, item.url]);
  for (const found of [wall, recent]) assert.deepEqual(Object.fromEntries(found), { "H-1": address, "H-2": address, "L-1": undefined });
});

test("the tidy-up saving old tickets again does not make them the ones finished last", async () => {
  const own = newWorld();
  const ids = Array.from({ length: 20 }, (_, index) => `T-${index + 1}`);
  const day = (id) => `2026-12-${id.slice(2).padStart(2, "0")}T10:00:00.000Z`;
  const app = addApp(own, "lab", {
    files: Object.fromEntries(ids.map((id) => [`tickets/ready/${id}.md`, `# ${id}\n`])),
    state: Object.fromEntries(ids.map((id) => [id, { status: "merged", updatedAt: day(id) }])),
  });
  await tidy({ repo: app.repo, base: "main" }, openState(app.dir, { now: () => new Date("2026-12-23T19:00:00.000Z") }));
  const newest = () => finished(own.home).map((item) => [item.id, item.at]);
  const expected = ids.slice(10).reverse().map((id) => [id, day(id)]);
  assert.deepEqual(newest(), expected);
  land(app.repo, "T-1", "2026-12-22T10:00:00+00:00", "T-1: its verdict reaches the branch weeks after the merge");
  assert.deepEqual(newest(), expected);
});
