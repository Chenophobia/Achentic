import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runOnce } from "../lib/alerts.mjs";
import { composeEntry, markMoved, withEntries } from "../../sensors/lib/log.mjs";
import { repoWebUrl, writeReleases } from "../lib/versions.mjs";
import { notify } from "../lib/notify.mjs";
import { collect } from "../../sensors/lib/errors.mjs";
import { intake } from "../../intake/lib/issues.mjs";
import { openState } from "../lib/state.mjs";
import { pause } from "../lib/order.mjs";
import { tempDir } from "./temp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const FAKE_GH = join(here, "fake-gh.mjs");
const ZWSP = "​";

let hubServer;
let hubUrl;
let hub;
let kumaServer;
let kumaUrl;
let kuma;

function stamp(iso) {
  return `<t:${Math.floor(Date.parse(iso) / 1000)}:t>`;
}

function listen(server) {
  return new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
}

before(async () => {
  hubServer = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      hub.requests.push(body);
      if (hub.status >= 200 && hub.status < 300) hub.posts.push(JSON.parse(body));
      res.writeHead(hub.status).end();
    });
  });
  kumaServer = createServer((req, res) => {
    if (kuma.status !== 200) return res.writeHead(kuma.status).end("{}");
    const body = kuma.pages[req.url];
    if (!body) return res.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ msg: "not found" }));
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
  });
  await listen(hubServer);
  await listen(kumaServer);
  hubUrl = `http://127.0.0.1:${hubServer.address().port}/hook`;
  kumaUrl = `http://127.0.0.1:${kumaServer.address().port}`;
});

after(() => {
  hubServer.close();
  kumaServer.close();
});

beforeEach(() => {
  hub = { posts: [], requests: [], status: 204 };
  kuma = { pages: {}, status: 200 };
});

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function root(prefix) {
  return tempDir(prefix);
}

function plainApp(home, name, { tickets = {}, monitoring, ticketFiles = {} } = {}) {
  const dir = join(home, name);
  const repo = join(dir, "work");
  mkdirSync(join(repo, "tickets", "ready"), { recursive: true });
  for (const [id, title] of Object.entries(ticketFiles)) writeFileSync(join(repo, "tickets", "ready", `${id}.md`), `${title}\n`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "repo"), repo);
  if (tickets) writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets, days: {} }));
  if (monitoring) writeFileSync(join(dir, "monitoring.json"), JSON.stringify(monitoring));
  return { dir, repo };
}

function originRepo(base, name, originName) {
  const origin = join(base, `${originName}.git`);
  const repo = join(base, name);
  git(base, "init", "-q", "--bare", "-b", "main", origin);
  git(base, "init", "-q", "-b", "main", repo);
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  const address = `https://github.com/me/${originName}.git`;
  git(repo, "config", `url.${origin}.insteadOf`, address);
  git(repo, "remote", "add", "origin", address);
  mkdirSync(join(repo, "tickets", "ready"), { recursive: true });
  writeFileSync(join(repo, "README.md"), "init\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  git(repo, "push", "-q", "origin", "main:main");
  return { origin, repo };
}

function ghDir(base) {
  const gh = join(base, "gh");
  mkdirSync(gh, { recursive: true });
  process.env.FAKE_GH = gh;
  return gh;
}

function setPrs(gh, list) {
  writeFileSync(join(gh, "prs.json"), JSON.stringify(list.map((pull) => ({ mergedAt: "2026-12-21T09:06:00.000Z", ...pull }))));
}

function prListCalls(gh) {
  const file = join(gh, "calls");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((entry) => typeof entry.path === "string" && entry.path.startsWith("pr list"));
}

function clock(iso) {
  return { t: new Date(iso) };
}

function baseConfig(home, seenFile, c, extra = {}) {
  const logs = [];
  const config = {
    home,
    seenFile,
    discordUrl: hubUrl,
    mcUrl: "https://example",
    extraRepos: [],
    blockGraceMs: 600_000,
    ghBin: FAKE_GH,
    maxAttempts: 3,
    now: () => new Date(c.t.getTime()),
    log: (line) => logs.push(line),
    ...extra,
  };
  return { config, logs };
}

function embedOf(post) {
  return post.embeds[0];
}

function fieldsOf(post) {
  return Object.fromEntries(embedOf(post).fields.filter((f) => f.name !== ZWSP).map((f) => [f.name, f.value]));
}

function wideFieldsOf(post) {
  return embedOf(post).fields.filter((f) => f.name === ZWSP).map((f) => f.value);
}

function assertCardShape(post, { color }) {
  assert.deepEqual(["username", "avatar_url"].filter((field) => field in post), []);
  assert.equal(post.content, "");
  assert.deepEqual(post.allowed_mentions, { parse: [] });
  assert.equal(post.flags, undefined);
  assert.equal(embedOf(post).color, color);
}

const RED = 15026253;
const GREEN = 3187820;
const BLUE = 37119;
const WAITS = "Merged. It waits for the next release.";

function readReleases(gh) {
  const file = join(gh, "releases.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function addCommit(repo, id, body) {
  writeFileSync(join(repo, "tickets", "ready", `${id}.md`), body);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", id);
  return git(repo, "rev-parse", "HEAD");
}

function addPlainCommit(repo, message) {
  writeFileSync(join(repo, "README.md"), `${message}\n`);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", message);
  return git(repo, "rev-parse", "HEAD");
}

function setContents(gh, entries) {
  const map = {};
  for (const entry of entries) map[`${entry.ref}:${entry.path}`] = entry.body ?? null;
  writeFileSync(join(gh, "contents.json"), JSON.stringify(map));
}

function mergedPr(number, headId, oid, title, mergedAt = "2026-12-21T09:05:00.000Z", files) {
  return { number, state: "MERGED", headRefName: `agent/${headId}`, baseRefName: "main", title, url: `https://github.com/me/app/pull/${number}`, mergeCommit: { oid }, mergedAt, ...(files ? { files } : {}) };
}

function verdictFiles(ids) {
  return ids.map((id) => ({ path: `docs/work/${id}/4-test/verdict.md` }));
}

function liveWorld(prefix, { live, initialized = true } = {}) {
  const base = root(prefix);
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const { repo, origin } = originRepo(base, "clone", "App");
  const dir = join(home, "app");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "repo"), repo);
  writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: {}, days: {} }));
  if (live !== null) writeFileSync(join(dir, "live.json"), JSON.stringify(live ?? { name: "App", commit: ["printcommit"], url: "https://app.test" }));
  const gh = ghDir(base);
  const seenFile = join(base, "seen.json");
  if (initialized) writeFileSync(seenFile, JSON.stringify({ initialized: true }));
  return { base, home, repo, origin, dir, gh, seenFile };
}

function cards(title) {
  return hub.posts.filter((post) => embedOf(post).title.startsWith(title));
}

test("with the webhook variable set, a ticket step, a failing sensor and an intake issue post nothing to it", async () => {
  const base = root("alerts-sender-");
  const repo = join(base, "app");
  mkdirSync(join(repo, "tickets", "ready"), { recursive: true });
  writeFileSync(join(repo, "tickets", "ready", "002-earlier.md"), "# Earlier\n");
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");

  const issuesServer = createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify([
      { number: 7, title: "Add a thing", body: "### Goal\n\nThing.\n\n### Done-check\n\nIt shows.", user: { login: "owner" }, html_url: "https://gh/issues/7" },
    ]));
  });
  await listen(issuesServer);
  const api = `http://127.0.0.1:${issuesServer.address().port}`;

  const state = openState(join(base, "state"));
  await notify({ discordUrl: hubUrl }, state, "APP-1 building: started", "line one\nline two");
  await collect({ repo, url: "http://127.0.0.1:1", org: "o", project: "p", token: "t", base: "main", minEvents: 1, dailyCap: 2, discordUrl: hubUrl }, state);
  await intake({ repo, github: "owner/app", authors: ["owner"], label: "agent", api, base: "main", discordUrl: hubUrl }, state);

  issuesServer.close();
  assert.equal(hub.requests.length, 0, "nothing posts to the webhook even though discordUrl is set everywhere");
  assert.ok(existsSync(join(repo, "tickets", "ready", "APP-3.md")), "the intake issue still became a ticket");
});

test("a blocked ticket posts once past the grace period, not again for the same reason, again for a new one", async () => {
  const base = root("alerts-blocked-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const app = plainApp(home, "Achentic", { tickets: {}, ticketFiles: { "ACH-26": "# Discord gets a message" } });
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c);

  await runOnce(config);
  assert.equal(hub.posts.length, 0, "baseline posts nothing");

  const block = (reason) => writeFileSync(join(app.dir, "state.json"), JSON.stringify({ tickets: { "ACH-26": { status: "blocked", reason, attempts: 3, branch: "agent/ACH-26" } }, days: {} }));
  block("Gates failed: 3 mission-control tests failing");
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "inside the grace period nothing is posted yet");
  const since = stamp(new Date(c.t.getTime()).toISOString());
  const sinceIso = new Date(c.t.getTime()).toISOString();

  c.t = new Date(c.t.getTime() + 601_000);
  await runOnce(config);
  assert.equal(hub.posts.length, 1, "crossing the grace threshold posts once");
  const post = hub.posts[0];
  assertCardShape(post, { color: RED });
  assert.equal(embedOf(post).title, "Blocked: Discord gets a message");
  assert.equal(embedOf(post).timestamp, sinceIso);
  assert.deepEqual(fieldsOf(post), { Project: "Achentic", Ticket: "ACH-26", Tries: "3 of 3", "Stuck since": since });
  assert.deepEqual(wideFieldsOf(post), ["Gates failed: 3 mission-control tests failing", "[Open ticket](https://example/#Achentic)"]);

  c.t = new Date(c.t.getTime() + 601_000);
  await runOnce(config);
  assert.equal(hub.posts.length, 1, "the same reason is never posted twice");

  block("Gates failed: a different test now");
  await runOnce(config);
  assert.equal(hub.posts.length, 1, "a new reason restarts the grace clock");
  c.t = new Date(c.t.getTime() + 601_000);
  await runOnce(config);
  assert.equal(hub.posts.length, 2, "the new reason posts once its own grace passes");
  c.t = new Date(c.t.getTime() + 601_000);
  await runOnce(config);
  assert.equal(hub.posts.length, 2, "and not again");
});

test("a block that clears within the grace period is never posted", async () => {
  const base = root("alerts-blocked-clear-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const app = plainApp(home, "Achentic", { tickets: {}, ticketFiles: { "ACH-9": "# Something" } });
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c);

  await runOnce(config);
  writeFileSync(join(app.dir, "state.json"), JSON.stringify({ tickets: { "ACH-9": { status: "blocked", reason: "flaky", attempts: 1 } }, days: {} }));
  c.t = new Date(c.t.getTime() + 120_000);
  await runOnce(config);
  writeFileSync(join(app.dir, "state.json"), JSON.stringify({ tickets: { "ACH-9": { status: "merged" } }, days: {} }));
  c.t = new Date(c.t.getTime() + 600_000);
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "the block was gone before the grace period elapsed");
});

test("a long blocked title is truncated at a word, with an ellipsis", async () => {
  const base = root("alerts-blocked-trunc-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const long = "A".repeat(200);
  plainApp(home, "app", { tickets: { "X-1": { status: "blocked", reason: "r", attempts: 2 } }, ticketFiles: { "X-1": `# ${long}` } });
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c, {});
  writeFileSync(seenFile, JSON.stringify({ initialized: true }));
  await runOnce(config);
  c.t = new Date(c.t.getTime() + 601_000);
  await runOnce(config);
  assert.equal(hub.posts.length, 1);
  const title = embedOf(hub.posts[0]).title;
  assert.equal(title, `Blocked: ${"A".repeat(39)}…`);
  assert.ok(title.length <= 256);
});

test("the mission control link in a Blocked card uses the project's home folder name, not its GitHub name", async () => {
  const base = root("alerts-folder-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const { repo } = originRepo(base, "clone", "Learn-Japanese-Anki");
  writeFileSync(join(repo, "tickets", "ready", "LJA-1.md"), "# Something\n");
  mkdirSync(join(home, "learn-japanese-anki"), { recursive: true });
  writeFileSync(join(home, "learn-japanese-anki", "repo"), repo);
  writeFileSync(join(home, "learn-japanese-anki", "state.json"), JSON.stringify({ tickets: { "LJA-1": { status: "blocked", reason: "boom", attempts: 1 } }, days: {} }));
  const seenFile = join(base, "seen.json");
  writeFileSync(seenFile, JSON.stringify({ initialized: true }));
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c);

  await runOnce(config);
  c.t = new Date(c.t.getTime() + 601_000);
  await runOnce(config);

  assert.equal(hub.posts.length, 1);
  const post = hub.posts[0];
  assert.equal(fieldsOf(post).Project, "Learn-Japanese-Anki", "the shown project text keeps the GitHub name");
  assert.deepEqual(wideFieldsOf(post), ["boom", "[Open ticket](https://example/#learn-japanese-anki)"]);
});

test("a merged pull request carrying one ticket is posted once, a PR that only names a ticket in its title or branch is not, and non-ticket PRs are not", async () => {
  const base = root("alerts-merged-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const { repo } = originRepo(base, "clone", "Learn-Japanese-Anki");
  writeFileSync(join(repo, "tickets", "ready", "LJA-19.md"), "# Talk tab: typed conversation partner\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "add LJA-19 ticket");
  const sha = git(repo, "rev-parse", "HEAD");
  mkdirSync(join(home, "lja"), { recursive: true });
  writeFileSync(join(home, "lja", "repo"), repo);
  writeFileSync(join(home, "lja", "state.json"), JSON.stringify({ tickets: { "LJA-5": { status: "merged" } }, days: {} }));
  const gh = ghDir(base);
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c);

  setPrs(gh, []);
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "baseline posts no merges");

  setPrs(gh, [
    { number: 8, state: "MERGED", headRefName: "agent/LJA-19", baseRefName: "main", title: "LJA-19: whatever", url: "https://github.com/me/app/pull/8", mergeCommit: { oid: sha }, mergedAt: "2026-12-21T09:05:00.000Z" },
    { number: 9, state: "MERGED", headRefName: "lja-tickets", baseRefName: "main", title: "Tickets LJA-20: Kana drill", url: "https://github.com/me/app/pull/9", mergeCommit: { oid: sha }, mergedAt: "2026-12-21T09:06:00.000Z" },
    { number: 10, state: "MERGED", headRefName: "dependabot/npm/foo", baseRefName: "main", title: "Bump foo from 1 to 2", url: "https://github.com/me/app/pull/10", mergeCommit: null },
  ]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);

  const byPr = (n) => hub.posts.find((post) => fieldsOf(post)["Pull request"] === `#${n}`);
  assert.equal(hub.posts.length, 1, "only the agent-branch merge is posted");

  const post8 = byPr(8);
  assertCardShape(post8, { color: GREEN });
  assert.equal(embedOf(post8).title, "Merged: Talk tab: typed conversation partner");
  assert.equal(embedOf(post8).timestamp, "2026-12-21T09:05:00.000Z");
  assert.deepEqual(fieldsOf(post8), { Project: "Learn-Japanese-Anki", Ticket: "LJA-19", "Pull request": "#8" });
  assert.deepEqual(wideFieldsOf(post8), ["Talk tab: typed conversation partner", WAITS, "[See the change](https://github.com/me/app/pull/8)"]);

  assert.equal(byPr(9), undefined, "a PR that only names a ticket in its title, with no verdict file and no agent/<id> branch, carries nothing");
  assert.equal(byPr(10), undefined, "a PR with no ticket id is not posted");

  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  assert.equal(hub.posts.length, 1, "nothing is posted twice");
});

test("a merged pull request carrying several tickets is one card, listing every id and one short name per line", async () => {
  const base = root("alerts-merged-multi-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const { repo } = originRepo(base, "clone", "Learn-Japanese-Anki");
  for (const [id, title] of [
    ["LJA-19", "# Talk tab: typed conversation partner"],
    ["LJA-20", "# Kana drill"],
    ["LJA-21", "# Streak counter"],
    ["LJA-22", "# Offline mode"],
  ]) {
    writeFileSync(join(repo, "tickets", "ready", `${id}.md`), `${title}\n`);
  }
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "tickets");
  const sha = git(repo, "rev-parse", "HEAD");
  mkdirSync(join(home, "lja"), { recursive: true });
  writeFileSync(join(home, "lja", "repo"), repo);
  writeFileSync(join(home, "lja", "state.json"), JSON.stringify({ tickets: {}, days: {} }));
  const gh = ghDir(base);
  setPrs(gh, []);
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c);
  await runOnce(config);

  setPrs(gh, [
    {
      number: 9,
      state: "MERGED",
      headRefName: "lja-multi",
      baseRefName: "main",
      title: "Tickets LJA-19, LJA-20, LJA-21, LJA-22",
      url: "https://github.com/me/app/pull/9",
      mergeCommit: { oid: sha },
      mergedAt: "2026-12-21T09:06:00.000Z",
      files: verdictFiles(["LJA-19", "LJA-20", "LJA-21", "LJA-22"]),
    },
  ]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);

  assert.equal(hub.posts.length, 1);
  const post = hub.posts[0];
  assert.equal(embedOf(post).title, "Merged: 4 tickets");
  assert.deepEqual(fieldsOf(post), { Project: "Learn-Japanese-Anki", Ticket: "LJA-19, LJA-20, LJA-21, LJA-22", "Pull request": "#9" });
  assert.equal(wideFieldsOf(post)[0], "Talk tab: typed conversation partner\nKana drill\nStreak counter\nOffline mode");
});

test("a merged pull request's field values stay under the per-field limit even with twelve tickets", async () => {
  const base = root("alerts-merged-limits-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const { repo } = originRepo(base, "clone", "BigRepo");
  const ids = Array.from({ length: 12 }, (_, i) => `BIG-${i + 1}`);
  for (const id of ids) writeFileSync(join(repo, "tickets", "ready", `${id}.md`), `# Ticket number ${id} does a thing worth describing at length\n`);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "tickets");
  const sha = git(repo, "rev-parse", "HEAD");
  mkdirSync(join(home, "big"), { recursive: true });
  writeFileSync(join(home, "big", "repo"), repo);
  writeFileSync(join(home, "big", "state.json"), JSON.stringify({ tickets: {}, days: {} }));
  const gh = ghDir(base);
  setPrs(gh, []);
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c);
  await runOnce(config);

  setPrs(gh, [{
    number: 50,
    state: "MERGED",
    headRefName: "big-batch",
    baseRefName: "main",
    title: `Tickets ${ids.join(", ")}`,
    url: "https://github.com/me/big/pull/50",
    mergeCommit: { oid: sha },
    mergedAt: "2026-12-21T09:05:00.000Z",
    files: verdictFiles(ids),
  }]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);

  assert.equal(hub.posts.length, 1);
  const embed = embedOf(hub.posts[0]);
  assert.ok(embed.title.length <= 256);
  for (const field of embed.fields) assert.ok(field.value.length <= 300, `${field.name || "field"} is ${field.value.length} chars`);
  assert.ok(embed.fields.length <= 25);
  assert.ok(JSON.stringify(embed).length < 6000);
});

test("a publish-branch pull request carries exactly the tickets with a verdict file, even when its title names only the first and the last", async () => {
  const base = root("alerts-publish-branch-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const { repo } = originRepo(base, "clone", "Achentic");
  for (const [id, title] of [["ACH-10", "# First"], ["ACH-11", "# Middle"], ["ACH-12", "# Last"]]) {
    writeFileSync(join(repo, "tickets", "ready", `${id}.md`), `${title}\n`);
  }
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "tickets");
  const sha = git(repo, "rev-parse", "HEAD");
  mkdirSync(join(home, "ach"), { recursive: true });
  writeFileSync(join(home, "ach", "repo"), repo);
  writeFileSync(join(home, "ach", "state.json"), JSON.stringify({ tickets: {}, days: {} }));
  const gh = ghDir(base);
  setPrs(gh, []);
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c);
  await runOnce(config);

  setPrs(gh, [{
    number: 9,
    state: "MERGED",
    headRefName: "publish",
    baseRefName: "main",
    title: "ACH-10 to ACH-12: 3 tickets",
    url: "https://github.com/me/app/pull/9",
    mergeCommit: { oid: sha },
    mergedAt: "2026-12-21T09:06:00.000Z",
    files: verdictFiles(["ACH-10", "ACH-11", "ACH-12"]),
  }]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);

  assert.equal(hub.posts.length, 1);
  assert.equal(fieldsOf(hub.posts[0]).Ticket, "ACH-10, ACH-11, ACH-12");
});

test("gh failing logs once and posts nothing, then succeeds on a later pass", async () => {
  const base = root("alerts-ghfail-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const { repo } = originRepo(base, "clone", "app");
  writeFileSync(join(repo, "tickets", "ready", "A-1.md"), "# A thing\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "ticket");
  const sha = git(repo, "rev-parse", "HEAD");
  mkdirSync(join(home, "app"), { recursive: true });
  writeFileSync(join(home, "app", "repo"), repo);
  const gh = ghDir(base);
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config, logs } = baseConfig(home, seenFile, c);

  setPrs(gh, [{ number: 3, state: "MERGED", headRefName: "agent/A-1", baseRefName: "main", title: "A-1: A thing", url: "https://github.com/me/app/pull/3", mergeCommit: { oid: sha } }]);
  writeFileSync(join(gh, "down"), "");
  await runOnce(config);
  assert.equal(hub.posts.length, 0);
  assert.ok(logs.some((line) => line.includes("gh failed")), "the failure is logged once");

  rmSync(join(gh, "down"));
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  assert.equal(hub.posts.length, 1, "the next look tries again and posts");
});

test("uptime: one failed heartbeat is quiet, two post Down once, recovery posts Back up, an unreadable page is silent", async () => {
  const base = root("alerts-uptime-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  plainApp(home, "Learn-Japanese-Anki", { tickets: {}, monitoring: { uptime: { url: kumaUrl, statusPage: "notes" } } });
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-14T10:00:00.000Z");
  const { config, logs } = baseConfig(home, seenFile, c);

  const page = { publicGroupList: [{ name: "Apps", monitorList: [{ id: 1, name: "Learn Japanese (public)" }] }] };
  const beats = (list) => ({ heartbeatList: { 1: list } });
  const up = { status: 1, time: "2026-12-14T09:59:00.000Z", msg: "" };
  const fail1 = { status: 0, time: "2026-12-14T10:02:00.000Z", msg: "502 Bad Gateway" };
  const fail2 = { status: 0, time: "2026-12-14T10:03:00.000Z", msg: "502 Bad Gateway" };

  kuma.pages = { "/api/status-page/notes": page, "/api/status-page/heartbeat/notes": beats([up]) };
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "baseline, healthy");

  kuma.pages["/api/status-page/heartbeat/notes"] = beats([up, fail1]);
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "one failed heartbeat says nothing");

  kuma.pages["/api/status-page/heartbeat/notes"] = beats([up, fail1, fail2]);
  await runOnce(config);
  assert.equal(hub.posts.length, 1, "two in a row post Down once");
  const downPost = hub.posts[0];
  assertCardShape(downPost, { color: RED });
  assert.equal(embedOf(downPost).title, "Down: Learn Japanese (public)");
  assert.equal(embedOf(downPost).timestamp, "2026-12-14T10:02:00.000Z");
  assert.deepEqual(fieldsOf(downPost), { Project: "Learn-Japanese-Anki", Since: stamp("2026-12-14T10:02:00.000Z") });
  assert.deepEqual(wideFieldsOf(downPost), ["502 Bad Gateway", `[Status page](${kumaUrl}/status/notes)`]);

  await runOnce(config);
  assert.equal(hub.posts.length, 1, "still down, not re-posted");

  kuma.status = 500;
  await runOnce(config);
  assert.equal(hub.posts.length, 1, "an unreadable status page posts nothing");
  assert.ok(logs.some((line) => line.includes("status page unreadable")));

  kuma.status = 200;
  kuma.pages["/api/status-page/heartbeat/notes"] = beats([fail2, up]);
  c.t = new Date("2026-12-14T10:16:00.000Z");
  await runOnce(config);
  assert.equal(hub.posts.length, 2, "recovery posts Back up");
  const backUpPost = hub.posts[1];
  assertCardShape(backUpPost, { color: GREEN });
  assert.equal(embedOf(backUpPost).title, "Back up: Learn Japanese (public)");
  assert.equal(embedOf(backUpPost).timestamp, "2026-12-14T10:16:00.000Z");
  assert.deepEqual(fieldsOf(backUpPost), { Project: "Learn-Japanese-Anki", "Down for": "14 min", Since: stamp("2026-12-14T10:02:00.000Z") });
  assert.deepEqual(wideFieldsOf(backUpPost), ["Answering again.", `[Status page](${kumaUrl}/status/notes)`]);
});

test("an Uptime Kuma heartbeat with no time zone is read as UTC, not the host machine's zone", async () => {
  const originalTz = process.env.TZ;
  process.env.TZ = "Europe/Lisbon";
  try {
    const base = root("alerts-tz-");
    const home = join(base, "home");
    mkdirSync(home, { recursive: true });
    plainApp(home, "notes", { tickets: {}, monitoring: { uptime: { url: kumaUrl, statusPage: "tz" } } });
    const seenFile = join(base, "seen.json");
    const c = clock("2026-07-14T10:00:00.000Z");
    const { config } = baseConfig(home, seenFile, c);

    const page = { publicGroupList: [{ name: "Apps", monitorList: [{ id: 1, name: "Notes" }] }] };
    const beats = (list) => ({ heartbeatList: { 1: list } });
    const up = { status: 1, time: "2026-07-14 09:59:00.000", msg: "" };
    const fail1 = { status: 0, time: "2026-07-14 10:02:00.000", msg: "boom" };
    const fail2 = { status: 0, time: "2026-07-14 10:03:00.000", msg: "boom" };

    kuma.pages = { "/api/status-page/tz": page, "/api/status-page/heartbeat/tz": beats([up]) };
    await runOnce(config);
    kuma.pages["/api/status-page/heartbeat/tz"] = beats([up, fail1]);
    await runOnce(config);
    kuma.pages["/api/status-page/heartbeat/tz"] = beats([up, fail1, fail2]);
    await runOnce(config);

    assert.equal(hub.posts.length, 1);
    const post = hub.posts[0];
    assert.equal(embedOf(post).timestamp, "2026-07-14T10:02:00.000Z", "the down-since moment is the UTC instant of the heartbeat, not shifted by the host's zone");
    assert.equal(fieldsOf(post).Since, stamp("2026-07-14T10:02:00.000Z"));
  } finally {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  }
});

test("alert files: one pass is quiet, two post Down once, removing the file posts Back up", async () => {
  const base = root("alerts-files-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  plainApp(home, "notes", { tickets: {} });
  const alerts = join(home, "alerts");
  mkdirSync(alerts, { recursive: true });
  const file = join(alerts, "notes-live-check.txt");
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-14T10:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c);

  await runOnce(config);
  writeFileSync(file, "live check failing, ticket cap reached\nnote appearing in the DOM not met");
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "present for one pass only");
  await runOnce(config);
  assert.equal(hub.posts.length, 1, "present for two passes posts Down");
  const post = hub.posts[0];
  assert.equal(embedOf(post).title, "Down: Live check", "the project appears once (in Project), not also in the title");
  assert.deepEqual(fieldsOf(post), { Project: "notes", Since: stamp(new Date(c.t.getTime()).toISOString()) });
  assert.equal(wideFieldsOf(post)[0], "live check failing, ticket cap reached\nnote appearing in the DOM not met");

  c.t = new Date("2026-12-14T10:05:00.000Z");
  rmSync(file);
  await runOnce(config);
  assert.equal(hub.posts.length, 2, "removing the file posts Back up");
  assert.equal(embedOf(hub.posts[1]).title, "Back up: Live check");
  assert.deepEqual(fieldsOf(hub.posts[1]), { Project: "notes", "Down for": "5 min", Since: stamp(new Date("2026-12-14T10:00:00.000Z").toISOString()) });
});

test("alert files: a key naming no project shows Mac mini, never repeating the key", async () => {
  const base = root("alerts-files-noproject-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  plainApp(home, "notes", { tickets: {} });
  const alerts = join(home, "alerts");
  mkdirSync(alerts, { recursive: true });
  const file = join(alerts, "dryrun-test.txt");
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-14T10:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c);

  await runOnce(config);
  writeFileSync(file, "dry run failed\nboom");
  await runOnce(config);
  await runOnce(config);
  assert.equal(hub.posts.length, 1);
  const post = hub.posts[0];
  assert.equal(embedOf(post).title, "Down: Dryrun test");
  assert.deepEqual(fieldsOf(post), { Project: "Mac mini", Since: stamp(new Date(c.t.getTime()).toISOString()) });
});

test("alert files: a Back up that fails to post is retried on the next pass, not dropped", async () => {
  const base = root("alerts-files-retry-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  plainApp(home, "notes", { tickets: {} });
  const alerts = join(home, "alerts");
  mkdirSync(alerts, { recursive: true });
  const file = join(alerts, "notes-live-check.txt");
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-14T10:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c);

  await runOnce(config);
  writeFileSync(file, "live check failing, ticket cap reached\nnote appearing in the DOM not met");
  await runOnce(config);
  await runOnce(config);
  assert.equal(hub.posts.length, 1, "present for two passes posts Down");

  c.t = new Date("2026-12-14T10:05:00.000Z");
  rmSync(file);
  hub.status = 500;
  await runOnce(config);
  assert.equal(hub.posts.length, 1, "the Back up failed to post and is not counted");

  hub.status = 204;
  c.t = new Date("2026-12-14T10:06:00.000Z");
  await runOnce(config);
  assert.equal(hub.posts.length, 2, "the next pass retries it and it arrives once");
  assert.equal(embedOf(hub.posts[1]).title, "Back up: Live check");
  assert.equal(fieldsOf(hub.posts[1])["Down for"], "6 min");

  await runOnce(config);
  assert.equal(hub.posts.length, 2, "and never a second time");
});

test("alert files: a file that never spans two passes posts nothing", async () => {
  const base = root("alerts-files-flap-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  plainApp(home, "notes", { tickets: {} });
  const alerts = join(home, "alerts");
  mkdirSync(alerts, { recursive: true });
  const file = join(alerts, "notes-errors.txt");
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-14T10:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c);

  await runOnce(config);
  writeFileSync(file, "error tracker not answering\nboom");
  await runOnce(config);
  rmSync(file);
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "it appeared and vanished within one pass");
});

test("the first pass takes current reality as a baseline and posts only on later genuine transitions", async () => {
  const base = root("alerts-baseline-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const { repo } = originRepo(base, "clone", "app");
  writeFileSync(join(repo, "tickets", "ready", "A-7.md"), "# Build the thing\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "ticket");
  const sha = git(repo, "rev-parse", "HEAD");
  const dir = join(home, "app");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "repo"), repo);
  writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: { "A-7": { status: "blocked", reason: "already failing", attempts: 3 } }, days: {} }));
  const alerts = join(home, "alerts");
  mkdirSync(alerts, { recursive: true });
  writeFileSync(join(alerts, "app-errors.txt"), "error tracker not answering\nboom");
  const gh = ghDir(base);
  setPrs(gh, [{ number: 1, state: "MERGED", headRefName: "agent/A-7", baseRefName: "main", title: "A-7: Build the thing", url: "https://github.com/me/app/pull/1", mergeCommit: { oid: sha } }]);
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c);

  await runOnce(config);
  assert.equal(hub.posts.length, 0, "the first pass posts nothing at all");

  writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: { "A-7": { status: "blocked", reason: "a brand new reason", attempts: 3 } }, days: {} }));
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "the new blocked reason is still inside its grace period");

  c.t = new Date(c.t.getTime() + 601_000);
  setPrs(gh, [
    { number: 1, state: "MERGED", headRefName: "agent/A-7", baseRefName: "main", title: "A-7: Build the thing", url: "https://github.com/me/app/pull/1", mergeCommit: { oid: sha } },
    { number: 2, state: "MERGED", headRefName: "agent/A-8", baseRefName: "main", title: "A-8: A fresh merge", url: "https://github.com/me/app/pull/2", mergeCommit: { oid: sha } },
  ]);
  rmSync(join(alerts, "app-errors.txt"));
  await runOnce(config);

  const kinds = hub.posts.map((post) => embedOf(post).title.split(":")[0]);
  assert.ok(kinds.includes("Blocked"), "the new blocked reason posts");
  assert.ok(kinds.includes("Merged"), "the fresh merge posts");
  assert.ok(kinds.includes("Back up"), "the vanished baseline alert file posts Back up");
  assert.equal(hub.posts.length, 3);
});

test("a failed post is retried and only counted when it succeeds; a restart re-posts nothing", async () => {
  const base = root("alerts-retry-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  plainApp(home, "app", { tickets: {}, ticketFiles: { "A-1": "# A thing" } });
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-21T09:00:00.000Z");

  writeFileSync(seenFile, JSON.stringify({ initialized: true }));
  writeFileSync(join(home, "app", "state.json"), JSON.stringify({ tickets: { "A-1": { status: "blocked", reason: "boom", attempts: 2 } }, days: {} }));

  const dead = createServer(() => {});
  await listen(dead);
  const deadUrl = `http://127.0.0.1:${dead.address().port}/hook`;
  await new Promise((resolve) => dead.close(resolve));

  const { config } = baseConfig(home, seenFile, c, { discordUrl: deadUrl });
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "first pass only establishes the pending block");

  c.t = new Date(c.t.getTime() + 601_000);
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "the closed port never reached the hub");

  config.discordUrl = hubUrl;
  await runOnce(config);
  assert.equal(hub.posts.length, 1, "the retry succeeds and posts once");

  const { config: restarted } = baseConfig(home, seenFile, c);
  await runOnce(restarted);
  assert.equal(hub.posts.length, 1, "a restart pointed at the same seen store re-posts nothing");
});

test("an extra repo is watched for merges and two clones of one remote are asked only once", async () => {
  const base = root("alerts-settings-");
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const shared = originRepo(base, "cloneA", "Shared");
  const cloneB = join(base, "cloneB");
  git(base, "init", "-q", "-b", "main", cloneB);
  git(cloneB, "config", "user.name", "test");
  git(cloneB, "config", "user.email", "test@localhost");
  git(cloneB, "remote", "add", "origin", shared.origin);
  for (const name of ["a", "b"]) {
    const dir = join(home, name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "repo"), name === "a" ? shared.repo : cloneB);
  }
  const extra = originRepo(base, "extra", "Extra");
  writeFileSync(join(extra.repo, "tickets", "ready", "E-1.md"), "# Extra ticket\n");
  git(extra.repo, "add", "-A");
  git(extra.repo, "commit", "-q", "-m", "ticket");
  const extraSha = git(extra.repo, "rev-parse", "HEAD");
  const gh = ghDir(base);
  setPrs(gh, []);
  const seenFile = join(base, "seen.json");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(home, seenFile, c, { extraRepos: [extra.repo] });

  await runOnce(config);
  assert.equal(prListCalls(gh).length, 2, "one pass asks each distinct remote once (shared clones deduped, plus the extra)");

  setPrs(gh, [{ number: 4, state: "MERGED", headRefName: "agent/E-1", baseRefName: "main", title: "E-1: Extra ticket", url: "https://github.com/me/extra/pull/4", mergeCommit: { oid: extraSha } }]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  const extraPost = hub.posts.find((post) => fieldsOf(post).Project === "Extra");
  assert.ok(extraPost, "the extra repo's merge is posted");
  assert.equal(fieldsOf(extraPost)["Pull request"], "#4");
});

test("a merged pull request gives one Merged card and no version, with and without live.json", async () => {
  for (const live of [null, undefined, { name: "App" }]) {
    hub.posts.length = 0;
    const w = liveWorld("v-merged-", { live });
    const c = clock("2026-12-21T09:00:00.000Z");
    const { config } = baseConfig(w.home, w.seenFile, c);
    const oid = addCommit(w.repo, "AP-1", "# A thing\nIn one sentence: It does a thing.\nVersion: minor\n");
    setPrs(w.gh, [mergedPr(2, "AP-1", oid, "AP-1: thing")]);

    await runOnce(config);
    c.t = new Date(c.t.getTime() + 6 * 60_000);
    await runOnce(config);

    assert.equal(readReleases(w.gh).length, 0, "no release was created");
    assert.equal(git(w.repo, "tag"), "", "no version tag was made");
    assert.equal(cards("New version").length, 0);
    assert.equal(cards("Merged").length, 1);
    assert.deepEqual(wideFieldsOf(cards("Merged")[0]).slice(0, 2), ["It does a thing.", WAITS]);
  }
});

test("a Merged card keeps the ticket's short name and sentence once only its decision log entry is left", async () => {
  const w = liveWorld("v-shortname-", { live: null });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c);
  const ticket = "# Ticket work never fills the machine's disk\n\nShort name: Disk stays free\n\n## Goal\nTest runs clean up\nafter themselves. More.\n";
  const oid = addPlainCommit(w.repo, "merge AP-1");
  setContents(w.gh, [{ ref: oid, path: "docs/ADR.md", body: withEntries(undefined, [composeEntry({ id: "AP-1", ticket, date: "2026-12-21" })]) }]);
  setPrs(w.gh, [mergedPr(2, "AP-1", oid, "AP-1: thing")]);

  await runOnce(config);

  const [merged] = cards("Merged");
  assert.equal(embedOf(merged).title, "Merged: Disk stays free");
  assert.ok(wideFieldsOf(merged).includes("Test runs clean up after themselves."));
});

test("a Merged card of a project whose log has moved is written from the clone's history, never from docs/ADR.md", async () => {
  const w = liveWorld("v-moved-", { live: null });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c);
  addCommit(w.repo, "AP-1", "# A thing\n\nShort name: Moved thing\nIn one sentence: It reads the clone.\n");
  git(w.repo, "rm", "-q", "tickets/ready/AP-1.md");
  git(w.repo, "commit", "-q", "-m", "AP-1: A thing (#2)");
  const oid = git(w.repo, "rev-parse", "HEAD");
  markMoved(w.repo);
  const stale = composeEntry({ id: "AP-1", ticket: "# Stale\n\nIn one sentence: A stale copy.\n", date: "2026-12-21" });
  setContents(w.gh, [{ ref: oid, path: "docs/ADR.md", body: withEntries(undefined, [stale]) }]);
  setPrs(w.gh, [mergedPr(2, "AP-1", oid, "AP-1: thing")]);

  await runOnce(config);

  const [merged] = cards("Merged");
  assert.equal(embedOf(merged).title, "Merged: Moved thing");
  assert.ok(wideFieldsOf(merged).includes("It reads the clone."));
});

test("the first pass of the new watcher posts no card for a pull request merged before it started, also with live.json", async () => {
  const w = liveWorld("v-upgrade-", { initialized: false });
  writeFileSync(w.seenFile, JSON.stringify({ initialized: true, merged: {}, versions: { app: { waiting: [] } } }));
  const c = clock("2026-12-22T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c);
  const oid = addCommit(w.repo, "AP-1", "# Old\n");
  const old = mergedPr(2, "AP-1", oid, "AP-1: old", "2026-12-21T09:05:00.000Z");
  setPrs(w.gh, [old]);

  await runOnce(config);
  assert.equal(hub.posts.length, 0, "what was merged before the watcher started is silent");

  const next = addCommit(w.repo, "AP-2", "# New\n");
  setPrs(w.gh, [old, mergedPr(3, "AP-2", next, "AP-2: new", "2026-12-22T09:03:00.000Z")]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  assert.deepEqual(hub.posts.map((post) => fieldsOf(post).Ticket), ["AP-2"]);
});

test("a project whose base is not on GitHub gets its Merged cards from the decision log in the clone", async () => {
  const w = liveWorld("v-local-", { live: { push: false } });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c);
  const entry = (id) => composeEntry({ id, ticket: `# Thing ${id}\nIn one sentence: It does ${id}.\n`, date: "2026-12-21" });
  const log = (...ids) => {
    mkdirSync(join(w.repo, "docs"), { recursive: true });
    writeFileSync(join(w.repo, "docs/ADR.md"), withEntries(undefined, ids.map(entry)));
    git(w.repo, "add", "-A");
    git(w.repo, "commit", "-q", "-m", ids.join(" "));
  };
  log("AP-1");
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "what the log already held is silent");

  log("AP-1", "AP-2");
  await runOnce(config);
  await runOnce(config);

  assert.equal(hub.posts.length, 1);
  assert.deepEqual(fieldsOf(hub.posts[0]), { Project: "App", Ticket: "AP-2" });
  assert.deepEqual(wideFieldsOf(hub.posts[0]), ["It does AP-2.", WAITS]);
  assert.equal(prListCalls(w.gh).length, 0, "gh is not asked about a project that is not on GitHub");
});

test("a live release gives one New version card, a failed one the Not up yet card, and neither twice", async () => {
  const w = liveWorld("v-cards-", { live: null });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c);
  const record = { version: "1.1.0", before: "1.0.0", changes: ["AP-1", "AP-2"], name: "App", url: "https://app.test", notesUrl: "https://github.test/me/app/releases/tag/v1.1.0", at: "a" };
  writeReleases(w.dir, { releases: [{ ...record, status: "deploying" }] });
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "nothing while it is being put live");

  writeReleases(w.dir, { releases: [{ ...record, status: "live" }, { ...record, version: "1.2.0", before: "1.1.0", status: "failed", reason: "the app did not answer", at: "b" }, { ...record, version: "1.3.0", status: "released", at: "c" }] });
  await runOnce(config);
  await runOnce(config);

  assert.deepEqual(hub.posts.map((post) => embedOf(post).title), ["New version: App 1.1.0", "Not up yet: App 1.2.0"]);
  assertCardShape(hub.posts[0], { color: BLUE });
  assert.deepEqual(fieldsOf(hub.posts[0]), { Before: "1.0.0", Changes: "2" });
  assert.deepEqual(wideFieldsOf(hub.posts[0]), ["[Open the app](https://app.test) · [Release notes](https://github.test/me/app/releases/tag/v1.1.0)"]);
  assertCardShape(hub.posts[1], { color: RED });
  assert.deepEqual(fieldsOf(hub.posts[1]), { Project: "App", Before: "1.1.0", Changes: "2" });
  assert.equal(wideFieldsOf(hub.posts[1])[0], "It was released, but it did not go live: the app did not answer");
});

test("the New version card names what came in without a ticket", async () => {
  const w = liveWorld("v-direct-", { live: null });
  const { config } = baseConfig(w.home, w.seenFile, clock("2026-12-21T09:00:00.000Z"));
  const direct = ["The page opens faster", "Two old pages are gone"];
  writeReleases(w.dir, { releases: [{ version: "1.1.1", before: "1.1.0", changes: [], direct, name: "App", url: "https://app.test", status: "live", at: "a" }] });

  await runOnce(config);

  assert.deepEqual(fieldsOf(hub.posts[0]), { Before: "1.1.0", Changes: "2" });
  assert.equal(wideFieldsOf(hub.posts[0])[0], direct.join("\n"));
});

test("a long reason on the Not up yet card keeps what was said last, which is where the error is", async () => {
  const w = liveWorld("v-long-", { live: null });
  const { config } = baseConfig(w.home, w.seenFile, clock("2026-12-21T09:00:00.000Z"));
  const exited = "the command that puts it live exited 1: ";
  const ordinary = `${"Changing the service to the new image and waiting for it; ".repeat(30)}Error response from daemon: manifest unknown`;
  const port = `docker: Error response from daemon: driver failed programming external connectivity on endpoint shop (${"9f".repeat(600)}): Bind for 0.0.0.0:80 failed: port is already allocated.`;
  const failed = (reason, at) => ({ version: "1.1.0", changes: [], name: "App", url: "https://app.test", status: "failed", reason: `${exited}${reason}`, at });
  writeReleases(w.dir, { releases: [failed(ordinary, "a"), failed(port, "b")] });

  await runOnce(config);

  const shown = hub.posts.map((post) => wideFieldsOf(post)[0]);
  for (const [value, end] of [[shown[0], "; Error response from daemon: manifest unknown"], [shown[1], "Bind for 0.0.0.0:80 failed: port is already allocated."]]) {
    assert.ok(value.startsWith("It was released, but it did not go live: …"), value);
    assert.ok(value.endsWith(end), value);
    assert.ok(value.length <= 1024, `${value.length} is more than Discord allows in a field`);
  }
});

test("repoWebUrl turns an https or a git@ remote into a web url", () => {
  assert.equal(repoWebUrl("https://github.com/me/app.git"), "https://github.com/me/app");
  assert.equal(repoWebUrl("git@github.com:me/app.git"), "https://github.com/me/app");
});

const OWN = "ACHENTIC_DISCORD_WEBHOOK_URL_";
const taken = (channel) => channel.titles.splice(0).sort();

async function channels(run) {
  const made = {};
  for (const name of ["common", "mine", "notes"]) {
    const channel = { titles: [], status: 204 };
    channel.server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        if (channel.status < 300) channel.titles.push(JSON.parse(body).embeds[0].title);
        res.writeHead(channel.status).end();
      });
    });
    await listen(channel.server);
    channel.url = `http://127.0.0.1:${channel.server.address().port}/hook`;
    made[name] = channel;
  }
  try {
    await run(made);
  } finally {
    for (const channel of Object.values(made)) channel.server.close();
  }
}

function alertFile(home, key) {
  mkdirSync(join(home, "alerts"), { recursive: true });
  writeFileSync(join(home, "alerts", `${key}.txt`), "not answering\n");
}

function quietWorld(prefix) {
  const base = root(prefix);
  const home = join(base, "home");
  mkdirSync(home, { recursive: true });
  const gh = ghDir(base);
  setPrs(gh, []);
  const seenFile = join(base, "seen.json");
  writeFileSync(seenFile, JSON.stringify({ initialized: true }));
  return { base, home, gh, seenFile, c: clock("2026-12-21T09:00:00.000Z") };
}

function blockedApp(home, name) {
  plainApp(home, name, { tickets: { "A-1": { status: "blocked", reason: "boom", attempts: 3 } }, ticketFiles: { "A-1": `# Stuck in ${name}` } });
}

async function blockedPasses(config, c) {
  await runOnce(config);
  c.t = new Date(c.t.getTime() + 601_000);
  await runOnce(config);
}

test("every kind of card goes to its own project's channel and to no other", async () => {
  await channels(async ({ common, mine, notes }) => {
    const { base, home, gh, seenFile, c } = quietWorld("alerts-channels-");
    const env = { [`${OWN}MY_APP`]: mine.url, [`${OWN}NOTES`]: notes.url, [`${OWN}MY`]: common.url };
    const { config } = baseConfig(home, seenFile, c, { discordUrl: common.url, env });
    const apps = {};
    for (const [name, originName] of [["my-app", "Mine"], ["notes", "Notes"]]) {
      const { repo } = originRepo(base, `clone-${name}`, originName);
      const dir = join(home, name);
      mkdirSync(dir);
      writeFileSync(join(dir, "repo"), repo);
      writeFileSync(join(dir, "monitoring.json"), JSON.stringify({ uptime: { url: kumaUrl, statusPage: name } }));
      apps[name] = { dir, repo };
    }
    plainApp(home, "my");
    const beats = (status) => {
      for (const name of Object.keys(apps)) {
        kuma.pages[`/api/status-page/${name}`] = { publicGroupList: [{ monitorList: [{ id: 1, name: `${name} web` }] }] };
        kuma.pages[`/api/status-page/heartbeat/${name}`] = { heartbeatList: { 1: [{ status }] } };
      }
    };
    beats(1);
    await runOnce(config);

    for (const [name, { dir, repo }] of Object.entries(apps)) {
      writeFileSync(join(repo, "tickets", "ready", "A-1.md"), `# Stuck in ${name}\n`);
      writeFileSync(join(repo, "tickets", "ready", "A-2.md"), `# Bug in ${name}\nBreaking: yes\n`);
      writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: { "A-1": { status: "blocked", reason: "boom", attempts: 3 } }, days: {} }));
      const release = { before: "1.0.0", changes: [], name, url: "https://app.test" };
      writeReleases(dir, { releases: [{ ...release, version: "1.1.0", status: "live", at: "a" }, { ...release, version: "1.2.0", status: "failed", at: "b" }] });
      alertFile(home, `${name}-live-check`);
      mkdirSync(join(dir, "tell"));
      writeFileSync(join(dir, "tell", "A-2.json"), JSON.stringify({ title: "Bug", brief: "broken" }));
    }
    pause(home, ["my-app", "notes"]);
    setPrs(gh, [mergedPr(2, "A-3", "0", "A-3: Merged change")]);
    beats(0);
    c.t = new Date(c.t.getTime() + 6 * 60_000);
    await runOnce(config);
    c.t = new Date(c.t.getTime() + 601_000);
    await runOnce(config);

    const expected = (name) => [
      `Blocked: Stuck in ${name}`,
      `Breaking bug waits: Bug in ${name}`,
      `Breaking fix started: Bug in ${name}`,
      "Down: Live check",
      `Down: ${name} web`,
      "Merged: Merged change",
      `New version: ${name} 1.1.0`,
      `Not up yet: ${name} 1.2.0`,
    ].sort();
    assert.deepEqual(taken(mine), expected("my-app"));
    assert.deepEqual(taken(notes), expected("notes"));
    assert.deepEqual(taken(common), []);

    rmSync(join(home, "alerts"), { recursive: true });
    beats(1);
    await runOnce(config);
    assert.deepEqual(taken(mine), ["Back up: Live check", "Back up: my-app web"]);
    assert.deepEqual(taken(notes), ["Back up: Live check", "Back up: notes web"]);
    assert.deepEqual(taken(common), []);
  });
});

test("a merge read from a clone, or of a watched repository that is a project's, goes to that project's channel", async () => {
  await channels(async ({ common, mine }) => {
    const local = liveWorld("alerts-channel-clone-", { live: { push: false } });
    const log = (...ids) => {
      mkdirSync(join(local.repo, "docs"), { recursive: true });
      writeFileSync(join(local.repo, "docs/ADR.md"), withEntries(undefined, ids.map((id) => composeEntry({ id, ticket: `# Thing ${id}\n`, date: "2026-12-21" }))));
      git(local.repo, "add", "-A");
      git(local.repo, "commit", "-q", "-m", ids.join(" "));
    };
    const c = clock("2026-12-21T09:00:00.000Z");
    const { config } = baseConfig(local.home, local.seenFile, c, { discordUrl: common.url, env: { [`${OWN}APP`]: mine.url } });
    log("AP-1");
    await runOnce(config);
    log("AP-1", "AP-2");
    await runOnce(config);
    assert.deepEqual(taken(mine), ["Merged: Thing AP-2"]);

    const other = originRepo(local.base, "unrelated", "Other");
    setPrs(local.gh, [mergedPr(4, "AP-3", "0", "AP-3: Watched")]);
    config.extraRepos = [local.repo, other.repo];
    c.t = new Date(c.t.getTime() + 6 * 60_000);
    await runOnce(config);
    assert.deepEqual(taken(mine), ["Merged: Watched"]);
    assert.deepEqual(taken(common), ["Merged: Watched"]);
  });
});

test("without an address of its own, and for a card of no project, the common channel is used", async () => {
  for (const empty of [{}, { [`${OWN}NOTES`]: "" }]) {
    await channels(async ({ common, mine }) => {
      const { home, seenFile, c } = quietWorld("alerts-common-");
      blockedApp(home, "my-app");
      blockedApp(home, "notes");
      alertFile(home, "backup-service");
      const { config } = baseConfig(home, seenFile, c, { discordUrl: common.url, env: { ...empty, [`${OWN}MY_APP`]: mine.url } });
      await blockedPasses(config, c);
      assert.deepEqual(taken(common), ["Blocked: Stuck in notes", "Down: Backup service"]);
      assert.deepEqual(taken(mine), ["Blocked: Stuck in my-app"]);
    });
  }
});

test("with only a project's address its cards are posted and the others are logged", async () => {
  await channels(async ({ mine }) => {
    const { home, seenFile, c } = quietWorld("alerts-only-own-");
    blockedApp(home, "my-app");
    blockedApp(home, "notes");
    const { config, logs } = baseConfig(home, seenFile, c, { discordUrl: undefined, env: { [`${OWN}MY_APP`]: mine.url } });
    await blockedPasses(config, c);
    assert.deepEqual(taken(mine), ["Blocked: Stuck in my-app"]);
    assert.ok(logs.includes("would post: Blocked: Stuck in notes"));
    assert.ok(logs.includes("posted: Blocked: Stuck in my-app"));
  });
});

test("a channel that refuses or does not answer holds back only its own cards, and no address is logged", async () => {
  await channels(async ({ common, mine, notes }) => {
    const { home, seenFile, c } = quietWorld("alerts-refused-");
    for (const name of ["my-app", "notes", "shop", "odd"]) blockedApp(home, name);
    const env = {
      [`${OWN}MY_APP`]: mine.url,
      [`${OWN}NOTES`]: notes.url,
      [`${OWN}SHOP`]: "http://127.0.0.1:1/made-up-path-one",
      [`${OWN}ODD`]: "made-up-host/made-up-path-two",
    };
    const { config, logs } = baseConfig(home, seenFile, c, { discordUrl: common.url, env });
    mine.status = 500;
    await blockedPasses(config, c);
    assert.deepEqual(taken(notes), ["Blocked: Stuck in notes"]);
    assert.deepEqual(taken(common), []);
    assert.ok(logs.includes(`post failed: ${OWN}MY_APP: Discord answered 500`));
    assert.ok(logs.some((line) => line.startsWith(`post failed: ${OWN}SHOP: no answer (`)));
    assert.ok(logs.some((line) => line.startsWith(`post failed: ${OWN}ODD: no answer (`)));
    for (const part of ["127.0.0.1", "made-up", "/hook"]) assert.ok(!logs.join("\n").includes(part), part);

    mine.status = 204;
    await runOnce(config);
    assert.deepEqual(taken(mine), ["Blocked: Stuck in my-app"]);
    assert.deepEqual(taken(notes), []);
    assert.deepEqual(taken(common), []);
  });
});

test("adding a project's address posts nothing again that the one channel already got", async () => {
  await channels(async ({ common, mine }) => {
    const { home, seenFile, c } = quietWorld("alerts-added-");
    blockedApp(home, "my-app");
    alertFile(home, "my-app-live-check");
    const { config } = baseConfig(home, seenFile, c, { discordUrl: common.url });
    await blockedPasses(config, c);
    assert.equal(taken(common).length, 2);
    config.env = { [`${OWN}MY_APP`]: mine.url };
    await blockedPasses(config, c);
    assert.deepEqual(taken(mine), []);
    assert.deepEqual(taken(common), []);

    alertFile(home, "my-app-errors");
    await blockedPasses(config, c);
    assert.deepEqual(taken(mine), ["Down: Errors"]);
    assert.deepEqual(taken(common), []);
  });
});
