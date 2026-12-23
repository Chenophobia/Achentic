import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { after, before, test } from "node:test";
import { tickets } from "../lib/data.mjs";
import { finished } from "../lib/recent.mjs";
import { createMissionControl } from "../server.mjs";
import { openState } from "../../orchestrator/lib/state.mjs";
import { tidy } from "../../orchestrator/lib/tidy.mjs";
import { KEY, addApp, git, helperWorld, put, until } from "../../orchestrator/test/helpers-harness.mjs";

const ORIGIN = "https://github.com/someone/shop";
let world;
let shop;
let notes;
let server;
let url;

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

async function get(path, headers = {}) {
  const res = await fetch(url + path, { headers: { authorization: "Bearer word", ...headers } });
  return { status: res.status, body: await res.json() };
}

async function post(path, body, headers = {}) {
  const res = await fetch(url + path, { method: "POST", headers: { authorization: "Bearer word", "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}

before(async () => {
  world = helperWorld();
  shop = addApp(world, "shop", {
    origin: `${ORIGIN}.git`,
    files: Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`tickets/ready/S-${index + 1}.md`, `# Shop ${index + 1}\n\nIn one sentence: You can buy thing ${index + 1}.\n`])),
    state: { "S-11": { status: "blocked", reason: "red" } },
  });
  for (let day = 1; day <= 10; day += 1) land(shop.repo, `S-${day}`, `2026-12-${String(day + 9).padStart(2, "0")}T10:00:00+01:00`, `S-${day}: Shop ${day} (#${day + 100})`);
  git(shop.repo, "tag", "v2.1.0");
  notes = addApp(world, "notes", {
    files: { "tickets/ready/N-1.md": "# Bigger buttons\n\n## Goal\nThe buttons are bigger. They were small.\n" },
    state: { "N-1": { status: "merged", updatedAt: "2026-12-18T09:30:00.000Z", pr: { number: 7, url: "https://github.com/someone/notes/pull/7" } } },
  });
  put(join(world.home, "alerts.seen.json"), JSON.stringify({ versions: { notes: { waiting: [{ version: "1.4.0", tickets: [{ id: "N-1" }] }] } } }));
  Object.assign(process.env, { ACHENTIC_ANT_BIN: world.config.antBin, ACHENTIC_GH_BIN: world.config.ghBin });
  server = createMissionControl({ home: world.home, claudeHome: join(world.root, "claude"), token: "word" });
  server.keepAliveTimeout = 0;
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  delete process.env.ACHENTIC_ANT_BIN;
  delete process.env.ACHENTIC_GH_BIN;
  server.close();
});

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

test("the new addresses ask for the access word like the others, and a question must come from the page", async () => {
  for (const path of ["/api/recent", "/api/helpers", "/api/helpers/teacher"]) assert.equal((await fetch(url + path)).status, 401);
  assert.equal((await fetch(`${url}/api/helpers/teacher/ask`, { method: "POST" })).status, 401);
  assert.equal((await post("/api/helpers/teacher/ask", { question: "Hi?" }, { origin: "https://elsewhere.example" })).status, 403);
  assert.equal((await post("/api/helpers/teacher/ask", { question: "Hi?" }, { "content-type": "text/plain" })).status, 403);
  assert.deepEqual(world.calls(), []);
});

test("a question is taken at once and its answer shows up at the helper's address", async () => {
  const none = await get("/api/helpers");
  assert.equal(none.body.length, 11);
  assert.deepEqual(none.body.find((helper) => helper.name === "teacher"), { name: "teacher", title: "Teacher", description: "Explains a ticket or a part of Achentic in plain words.", wakes: "ask" });

  const asked = await post("/api/helpers/teacher/ask", { question: "--What is S-11?", ticket: "shop:S-11" });
  assert.equal(asked.status, 202);
  const one = await until(async () => {
    const { body } = await get("/api/helpers/teacher");
    return body.answers.length > 0 && body;
  });
  assert.equal(one.answers[0].question, "--What is S-11?");
  assert.match(world.sent()[0], /You can buy thing 11\./);
  const { answeredAt, ...card } = (await get("/api/helpers")).body.find((helper) => helper.name === "teacher");
  assert.ok(Date.parse(answeredAt));
  assert.deepEqual([card.headline, card.answer, card.costUsd], ["All is well", "It works.", 0.07]);
});

test("a helper's address gives its last twenty answers, newest first", async () => {
  const rows = Array.from({ length: 25 }, (_, index) => JSON.stringify({ helper: "coach", at: "2026-12-20T10:00:00.000Z", question: `${index}`, text: `Answer ${index}`, headline: "", costUsd: 0 }));
  put(join(world.home, "helpers/answers/coach.jsonl"), `${rows.join("\n")}\n`);
  const { body } = await get("/api/helpers/coach");
  assert.deepEqual(body.answers.map((row) => row.question), Array.from({ length: 20 }, (_, index) => `${24 - index}`));
});

test("a question that cannot be asked is refused with the reason", async () => {
  const refused = async (name, body) => {
    const answer = await post(`/api/helpers/${name}/ask`, body);
    return [answer.status, answer.body.error];
  };
  assert.deepEqual(await refused("nobody", { question: "Hi?" }), [404, "No such helper."]);
  assert.equal((await get("/api/helpers/nobody")).status, 404);
  assert.deepEqual(await refused("teacher", { question: " " }), [400, "Ask a question."]);
  assert.deepEqual(await refused("teacher", null), [400, "Ask a question."]);
  assert.deepEqual(await refused("teacher", { question: "Hi?", ticket: "shop:S-99" }), [400, "No such ticket. Name it as <app>:<id>."]);
  const spend = join(world.home, "helpers/spend.json");
  put(spend, JSON.stringify({ [new Date().toLocaleDateString("sv-SE")]: 295 }));
  const [status, reason] = await refused("teacher", { question: "Hi?" });
  assert.equal(status, 409);
  assert.match(reason, /used up/);
  rmSync(spend);
  const keyFile = join(world.home, "helpers.env");
  rmSync(keyFile);
  const [missing, why] = await refused("teacher", { question: "Hi?" });
  assert.equal(missing, 409);
  assert.match(why, /helpers\.env is missing/);
  assert.equal((await get("/api/helpers")).status, 200);
  assert.equal((await get("/api/recent")).body.length, 10);
  put(keyFile, `ANTHROPIC_API_KEY=${KEY}\n`);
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
  const own = helperWorld();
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
  const own = helperWorld();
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

test("another process mission control starts does not have the key", async () => {
  const listed = world.calls("list").length;
  await post("/api/helpers/teacher/ask", { question: "Hi?", ticket: "shop:S-11" });
  const seen = join(world.root, "node.env");
  put(join(world.root, "spy.mjs"), `import { appendFileSync } from "node:fs";\nappendFileSync(${JSON.stringify(seen)}, JSON.stringify([process.argv, process.env]) + "\\n");\n`);
  process.env.NODE_OPTIONS = `--import=${join(world.root, "spy.mjs")}`;
  try {
    assert.equal((await post("/api/apps/shop/tickets/S-11/decision", { action: "reject" })).status, 202);
  } finally {
    delete process.env.NODE_OPTIONS;
  }
  const child = await until(() => existsSync(seen) && readFileSync(seen, "utf8").split("\n").find((line) => line.includes('"decide"')));
  assert.ok(!child.includes(KEY) && !child.includes("ANTHROPIC_API_KEY"));
  await until(() => JSON.parse(readFileSync(join(shop.dir, "state.json"), "utf8")).tickets["S-11"].status === "rejected");
  await until(() => !existsSync(join(shop.dir, "lock")) && !existsSync(join(world.home, "helpers/lock")) && world.calls("list").length >= listed + 2);
});
