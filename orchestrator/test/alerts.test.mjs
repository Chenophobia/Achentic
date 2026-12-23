import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runOnce } from "../lib/alerts.mjs";
import { composeEntry } from "../lib/closing.mjs";
import { withEntries } from "../../sensors/lib/log.mjs";
import { compareSemver, parseSemver, repoWebUrl } from "../lib/versions.mjs";
import { notify } from "../lib/notify.mjs";
import { collect } from "../../sensors/lib/errors.mjs";
import { intake } from "../../intake/lib/issues.mjs";
import { openState } from "../lib/state.mjs";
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
  git(repo, "remote", "add", "origin", origin);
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
    wake: () => {},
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
  assert.equal(post.username, "Achentic");
  assert.equal(post.content, "");
  assert.deepEqual(post.allowed_mentions, { parse: [] });
  assert.equal(post.flags, undefined);
  assert.equal(embedOf(post).color, color);
}

const RED = 15026253;
const GREEN = 3187820;
const BLUE = 37119;

function setReleases(gh, list) {
  writeFileSync(join(gh, "releases.json"), JSON.stringify(list));
}

function readReleases(gh) {
  const file = join(gh, "releases.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

function releaseArgs(gh) {
  const file = join(gh, "release-args");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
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

function apiCalls(gh, pathIncludes) {
  const file = join(gh, "calls");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((entry) => typeof entry.path === "string" && entry.path.startsWith("repos/") && entry.path.includes(pathIncludes));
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
  const running = { sha: git(repo, "rev-parse", "HEAD") };
  const runCommit = () => ({ code: 0, stdout: `${running.sha}\n`, timedOut: false });
  return { base, home, repo, origin, dir, gh, seenFile, running, runCommit };
}

function versionCards(title) {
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
  assert.deepEqual(wideFieldsOf(post8), ["Talk tab: typed conversation partner", "[See the change](https://github.com/me/app/pull/8)"]);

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

test("a project without live.json versions nothing and keeps its Merged card", async () => {
  const w = liveWorld("v-nolive-", { live: null });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const oid = addCommit(w.repo, "AP-1", "# A thing\nIn one sentence: It does a thing.\nVersion: minor\n");
  setPrs(w.gh, [mergedPr(2, "AP-1", oid, "AP-1: thing")]);

  await runOnce(config);

  assert.equal(versionCards("New version").length, 0, "no version card");
  assert.equal(readReleases(w.gh).length, 0, "no release was created");
  const merged = versionCards("Merged");
  assert.equal(merged.length, 1, "the Merged card still posts");
  assert.equal(fieldsOf(merged[0]).Project, "App");
});

test("a Merged card keeps the ticket's short name and sentence once only its decision log entry is left", async () => {
  const w = liveWorld("v-shortname-", { live: null });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const ticket = "# Ticket work never fills the machine's disk\n\nShort name: Disk stays free\n\n## Goal\nTest runs clean up\nafter themselves. More.\n";
  const oid = addPlainCommit(w.repo, "merge AP-1");
  setContents(w.gh, [{ ref: oid, path: "docs/ADR.md", body: withEntries(undefined, [composeEntry({ id: "AP-1", ticket, date: "2026-12-21" })]) }]);
  setPrs(w.gh, [mergedPr(2, "AP-1", oid, "AP-1: thing")]);

  await runOnce(config);

  const [merged] = versionCards("Merged");
  assert.equal(embedOf(merged).title, "Merged: Disk stays free");
  assert.ok(wideFieldsOf(merged).includes("Test runs clean up after themselves."));
});

test("an invalid live.json is treated as missing, logged once, and the Merged card still posts", async () => {
  const w = liveWorld("v-badlive-", { live: { name: "App" } });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config, logs } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const oid = addCommit(w.repo, "AP-1", "# A thing\nIn one sentence: It does a thing.\n");
  setPrs(w.gh, [mergedPr(2, "AP-1", oid, "AP-1: thing")]);

  await runOnce(config);

  assert.equal(readReleases(w.gh).length, 0, "no release while live.json is invalid");
  assert.equal(versionCards("Merged").length, 1, "the Merged card posts because the app is not treated as live");
  assert.equal(logs.filter((line) => line.includes("live.json is missing")).length, 1, "logged exactly once in the pass");
});

test("a live project with no release yet gets v1.0.0 on the running commit, with no card", async () => {
  const w = liveWorld("v-bootstrap-");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });

  await runOnce(config);

  const releases = readReleases(w.gh);
  assert.equal(releases.length, 1);
  assert.equal(releases[0].tagName, "v1.0.0");
  assert.equal(releases[0].targetCommitish, w.running.sha);
  assert.equal(hub.posts.length, 0, "no card for the bootstrap version");
  const args = releaseArgs(w.gh);
  assert.equal(args.length, 1);
  assert.deepEqual(args[0], ["release", "create", "v1.0.0", "--target", w.running.sha, "--title", "App 1.0.0", "--notes", "Initial version."]);
});

test("the stand-in refuses a release list field the real gh 2.95 refuses, and the watcher never asks for it", async () => {
  const w = liveWorld("v-strict-");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  const oid = addCommit(w.repo, "AP-1", "# A thing\nIn one sentence: It does a thing.\nVersion: fix\n");
  setPrs(w.gh, [mergedPr(2, "AP-1", oid, "AP-1: thing")]);

  await runOnce(config);
  assert.deepEqual(readReleases(w.gh).map((r) => r.tagName).sort(), ["v1.0.0", "v1.0.1"], "the watcher still finds and makes versions with the stricter stand-in");

  const direct = spawnSync(process.execPath, [FAKE_GH, "release", "list", "--json", "tagName,targetCommitish", "-L", "100"], { cwd: w.repo, env: { ...process.env, FAKE_GH: w.gh }, encoding: "utf8" });
  assert.equal(direct.status, 1, "the stand-in itself would refuse the old call if the watcher ever made it again");
  assert.match(direct.stderr, /targetCommitish/);
});

test("versions are compared as numbers, so 1.10.0 is newer than 1.9.0", async () => {
  assert.ok(compareSemver(parseSemver("1.10.0"), parseSemver("1.9.0")) > 0);
  const w = liveWorld("v-numeric-");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.9.0", targetCommitish: c0 }, { tagName: "v1.10.0", targetCommitish: c0 }]);
  const oid = addCommit(w.repo, "AP-1", "# A thing\nIn one sentence: It does a thing.\nVersion: fix\n");
  setPrs(w.gh, [mergedPr(2, "AP-1", oid, "AP-1: thing")]);

  await runOnce(config);

  const created = readReleases(w.gh).filter((r) => r.tagName !== "v1.9.0" && r.tagName !== "v1.10.0");
  assert.deepEqual(created.map((r) => r.tagName), ["v1.10.1"], "bumped from 1.10.0, not 1.9.0");

  const compares = apiCalls(w.gh, "/compare/");
  assert.ok(compares.length > 0, "at least one comparison was made");
  for (const call of compares) {
    const jqAt = call.args.indexOf("--jq");
    assert.ok(jqAt !== -1 && call.args[jqAt + 1] === ".status", "every compare asks GitHub for the status only, not the whole comparison");
  }
});

async function bumpWith(prefix, levels) {
  const w = liveWorld(prefix);
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.2.3", targetCommitish: c0 }]);
  const ids = levels.map((_, i) => `AP-${i + 1}`);
  let oid = c0;
  ids.forEach((id, i) => {
    const line = levels[i] ? `Version: ${levels[i]}\n` : "";
    oid = addCommit(w.repo, id, `# ${id}\nIn one sentence: Does ${id}.\n${line}`);
  });
  const single = ids.length === 1;
  setPrs(w.gh, [mergedPr(2, single ? ids[0] : "multi", oid, single ? `${ids[0]}: thing` : `Tickets ${ids.join(", ")}`, undefined, single ? undefined : verdictFiles(ids))]);
  await runOnce(config);
  return readReleases(w.gh).filter((r) => r.tagName !== "v1.2.3").map((r) => r.tagName);
}

test("a merged PR bumps the version by its biggest ticket, defaulting to fix", async () => {
  assert.deepEqual(await bumpWith("v-fix-", [undefined]), ["v1.2.4"], "no Version line counts as fix");
  assert.deepEqual(await bumpWith("v-unrec-", ["banana"]), ["v1.2.4"], "an unrecognised word counts as fix");
  assert.deepEqual(await bumpWith("v-minor-", ["minor"]), ["v1.3.0"]);
  assert.deepEqual(await bumpWith("v-major-", ["major"]), ["v2.0.0"]);
  assert.deepEqual(await bumpWith("v-biggest-", ["fix", "minor", "major"]), ["v2.0.0"], "several tickets take the biggest");
});

test("the ticket text comes from GitHub at the merge commit, even when the checkout's tree does not have it", async () => {
  const w = liveWorld("v-ghtext-");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  const oid = addPlainCommit(w.repo, "merge AP-1");
  setContents(w.gh, [{ ref: oid, path: "tickets/ready/AP-1.md", body: "# A thing\nIn one sentence: It does a thing.\nVersion: minor\n" }]);
  setPrs(w.gh, [mergedPr(2, "AP-1", oid, "AP-1: thing")]);

  await runOnce(config);

  assert.deepEqual(readReleases(w.gh).map((r) => r.tagName), ["v1.0.0", "v1.1.0"], "a minor version was made from GitHub's copy of the ticket, not a guess");
});

test("a merged ticket's version comes from its decision log entry once its files are gone, and the bring-over pull request makes none", async () => {
  const w = liveWorld("v-log-");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: w.running.sha }]);
  const oid1 = addPlainCommit(w.repo, "merge AP-1");
  const oid2 = addPlainCommit(w.repo, "bring over AP-0");
  const oid3 = addPlainCommit(w.repo, "publish AP-2");
  const entry = (id, version) => `## ${id}: A thing\n\nMerged: 2026-12-21 · Version: ${version}\n\nIt does a thing.\n`;
  const log = `# Decision log\n\n${entry("AP-2", "major")}\n${entry("AP-1", "minor")}\n${entry("AP-0", "major")}`;
  setContents(w.gh, [oid1, oid2, oid3].map((ref) => ({ ref, path: "docs/ADR.md", body: log })));
  const listed = "<!-- achentic:tickets -->\n- AP-2: A thing — PASS\n<!-- /achentic:tickets -->";
  setPrs(w.gh, [
    mergedPr(2, "AP-1", oid1, "AP-1: thing", "2026-12-21T09:01:00.000Z"),
    { ...mergedPr(3, "decision-log", oid2, "Decision log", "2026-12-21T09:02:00.000Z", verdictFiles(["AP-0"])) },
    { ...mergedPr(4, "x", oid3, "publish", "2026-12-21T09:03:00.000Z"), headRefName: "tickets", body: listed },
  ]);

  await runOnce(config);

  assert.deepEqual(readReleases(w.gh).map((release) => release.tagName), ["v1.0.0", "v1.1.0", "v2.0.0"]);
});

test("when GitHub cannot give the ticket text, no version is made that pass and a later pull request gets no number ahead of it", async () => {
  const w = liveWorld("v-ghtextfail-");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config, logs } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  const oid1 = addPlainCommit(w.repo, "merge AP-1");
  const oid2 = addPlainCommit(w.repo, "merge AP-2");
  setContents(w.gh, [{ ref: oid2, path: "tickets/ready/AP-2.md", body: "# Second\nIn one sentence: Second thing.\nVersion: fix\n" }]);
  setPrs(w.gh, [
    mergedPr(2, "AP-1", oid1, "AP-1: thing", "2026-12-21T09:01:00.000Z"),
    mergedPr(3, "AP-2", oid2, "AP-2: thing", "2026-12-21T09:02:00.000Z"),
  ]);

  await runOnce(config);
  assert.deepEqual(readReleases(w.gh).map((r) => r.tagName), ["v1.0.0"], "neither pull request got a version, even though the second one's text was available");
  assert.ok(logs.some((line) => line.includes("ticket text")), "the failed read is logged");

  setContents(w.gh, [
    { ref: oid1, path: "tickets/ready/AP-1.md", body: "# First\nIn one sentence: First thing.\nVersion: minor\n" },
    { ref: oid2, path: "tickets/ready/AP-2.md", body: "# Second\nIn one sentence: Second thing.\nVersion: fix\n" },
  ]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  assert.deepEqual(readReleases(w.gh).map((r) => r.tagName).sort(), ["v1.0.0", "v1.1.0", "v1.1.1"], "both are made in order once GitHub can give both");
});

test("a merged PR without any ticket id makes no version", async () => {
  const w = liveWorld("v-noticket-");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  const oid = addCommit(w.repo, "note", "# note\n");
  setPrs(w.gh, [mergedPr(2, "dependabot/npm/foo", oid, "Bump foo from 1 to 2")]);

  await runOnce(config);

  assert.deepEqual(readReleases(w.gh).map((r) => r.tagName), ["v1.0.0"], "no new release");
  assert.equal(hub.posts.length, 0);
});

test("the same PR never gets two versions, across a double run and a lost memory file", async () => {
  const w = liveWorld("v-dedup-");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  const c1 = addCommit(w.repo, "AP-1", "# A thing\nIn one sentence: It does a thing.\nVersion: fix\n");
  setPrs(w.gh, [mergedPr(2, "AP-1", c1, "AP-1: thing")]);

  await runOnce(config);
  assert.deepEqual(readReleases(w.gh).map((r) => r.tagName).sort(), ["v1.0.0", "v1.0.1"], "one version created");

  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  assert.equal(readReleases(w.gh).length, 2, "running again right after makes no second version");

  writeFileSync(w.seenFile, JSON.stringify({ initialized: true }));
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  assert.equal(readReleases(w.gh).length, 2, "a lost memory file still makes no second version (dedup is from GitHub)");
});

test("when gh release create fails, nothing is created and a later PR gets no number ahead of it", async () => {
  const w = liveWorld("v-createfail-");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config, logs } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  const c1 = addCommit(w.repo, "AP-1", "# First\nIn one sentence: First thing.\nVersion: fix\n");
  const c2 = addCommit(w.repo, "AP-2", "# Second\nIn one sentence: Second thing.\nVersion: fix\n");
  setPrs(w.gh, [
    mergedPr(2, "AP-1", c1, "AP-1: thing", "2026-12-21T09:01:00.000Z"),
    mergedPr(3, "AP-2", c2, "AP-2: thing", "2026-12-21T09:02:00.000Z"),
  ]);
  writeFileSync(join(w.gh, "release-fail"), "");

  await runOnce(config);
  assert.deepEqual(readReleases(w.gh).map((r) => r.tagName), ["v1.0.0"], "neither PR got a version");
  assert.ok(logs.some((line) => line.includes("release v1.0.1 failed")));

  rmSync(join(w.gh, "release-fail"));
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  assert.deepEqual(readReleases(w.gh).map((r) => r.tagName).sort(), ["v1.0.0", "v1.0.1", "v1.0.2"], "both are made in order on the next pass");
});

test("a version becomes up and posts one blue card with the right fields and link", async () => {
  const w = liveWorld("v-up-", { initialized: false });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  w.running.sha = c0;
  await runOnce(config);

  const c1 = addCommit(w.repo, "AP-1", "# Talk tab\nIn one sentence: You can chat with a typed partner.\nVersion: minor\n");
  setPrs(w.gh, [mergedPr(2, "AP-1", c1, "AP-1: thing")]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  assert.equal(versionCards("New version").length, 0, "not up while the old commit still runs");

  w.running.sha = c1;
  c.t = new Date(c.t.getTime() + 60_000);
  await runOnce(config);

  const cards = versionCards("New version");
  assert.equal(cards.length, 1);
  const post = cards[0];
  assertCardShape(post, { color: BLUE });
  assert.equal(embedOf(post).title, "New version: App 1.1.0");
  assert.equal(embedOf(post).timestamp, new Date(c.t.getTime()).toISOString());
  assert.deepEqual(fieldsOf(post), { Type: "New feature", Before: "1.0.0", Ticket: "AP-1" });
  assert.deepEqual(wideFieldsOf(post), [
    "You can chat with a typed partner.",
    "[Open the app](https://app.test) · [All that changed](https://github.test/me/app/releases/tag/v1.1.0)",
  ]);
});

test("several versions going up together give one card for the newest", async () => {
  const w = liveWorld("v-batch-", { initialized: false });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  w.running.sha = c0;
  await runOnce(config);

  const levelFor = (n) => (n === 12 ? "major" : n % 3 === 0 ? "minor" : "fix");
  let oid = c0;
  const prs = [];
  for (let group = 0; group < 3; group += 1) {
    const ids = [];
    for (let k = 1; k <= 4; k += 1) {
      const n = group * 4 + k;
      const id = `BIG-${n}`;
      ids.push(id);
      oid = addCommit(w.repo, id, `# ${id}\nIn one sentence: Ticket ${id} shipped.\nVersion: ${levelFor(n)}\n`);
    }
    prs.push(mergedPr(2 + group, "multi", oid, `Tickets ${ids.join(", ")}`, `2026-12-21T09:0${group + 1}:00.000Z`, verdictFiles(ids)));
  }
  setPrs(w.gh, prs);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  assert.equal(versionCards("New version").length, 0, "nothing up yet");

  w.running.sha = oid;
  c.t = new Date(c.t.getTime() + 60_000);
  await runOnce(config);

  const cards = versionCards("New version");
  assert.equal(cards.length, 1, "one card for all three versions");
  const post = cards[0];
  assert.equal(embedOf(post).title, "New version: App 2.0.0", "newest version in the title");
  assert.equal(fieldsOf(post).Before, "1.0.0", "the version that ran before any of them");
  assert.equal(fieldsOf(post).Type, "Big change", "the biggest type among them");
  const sentences = wideFieldsOf(post)[0].split("\n");
  assert.equal(sentences.length, 11, "ten ticket lines then a summary line");
  assert.equal(sentences[10], "and 2 more");
  const embed = embedOf(post);
  assert.ok(embed.title.length <= 256);
  for (const field of embed.fields) assert.ok(field.value.length <= 300, `${field.name || "field"} is ${field.value.length} chars`);
  assert.ok(embed.fields.length <= 25);
  assert.ok(JSON.stringify(embed).length < 6000);
});

test("a New version card lists whole sentences only, as many as fit in 1000 characters, then and N more", async () => {
  const w = liveWorld("v-long-", { initialized: false });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  w.running.sha = c0;
  await runOnce(config);

  const ids = Array.from({ length: 12 }, (_, i) => `BIG-${i + 1}`);
  const sentence = `${"A".repeat(199)}.`;
  let oid = c0;
  for (const id of ids) oid = addCommit(w.repo, id, `# ${id}\nIn one sentence: ${sentence}\nVersion: fix\n`);
  setPrs(w.gh, [{
    number: 50,
    state: "MERGED",
    headRefName: "big-batch",
    baseRefName: "main",
    title: `${ids[0]} to ${ids.at(-1)}: 12 tickets`,
    url: "https://github.com/me/app/pull/50",
    mergeCommit: { oid },
    mergedAt: "2026-12-21T09:05:00.000Z",
    files: verdictFiles(ids),
  }]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  w.running.sha = oid;
  c.t = new Date(c.t.getTime() + 60_000);
  await runOnce(config);

  const cards = versionCards("New version");
  assert.equal(cards.length, 1);
  const value = wideFieldsOf(cards[0])[0];
  const lines = value.split("\n");
  assert.equal(lines.length, 5, "four whole 200-character sentences fit in the 1000-character budget, then a summary line");
  for (const line of lines.slice(0, 4)) assert.equal(line, sentence, "never cut mid-sentence");
  assert.equal(lines[4], "and 8 more");
  assert.ok(value.length <= 1000);
});

test("in a live project a merge posts the version card path only, never a Merged card", async () => {
  const w = liveWorld("v-replace-", { initialized: false });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  await runOnce(config);

  const c1 = addCommit(w.repo, "AP-1", "# A thing\nIn one sentence: It does a thing.\nVersion: fix\n");
  setPrs(w.gh, [mergedPr(2, "AP-1", c1, "AP-1: thing")]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  w.running.sha = c1;
  c.t = new Date(c.t.getTime() + 60_000);
  await runOnce(config);

  assert.equal(versionCards("Merged").length, 0, "no Merged card in a live project");
  assert.equal(versionCards("New version").length, 1, "at most one card per merge, the version card");
});

test("a version is announced once, and nothing re-posts after a restart", async () => {
  const w = liveWorld("v-once-", { initialized: false });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  await runOnce(config);
  const c1 = addCommit(w.repo, "AP-1", "# A thing\nIn one sentence: It does a thing.\nVersion: minor\n");
  setPrs(w.gh, [mergedPr(2, "AP-1", c1, "AP-1: thing")]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  w.running.sha = c1;
  c.t = new Date(c.t.getTime() + 60_000);
  await runOnce(config);
  assert.equal(versionCards("New version").length, 1, "announced once");

  const { config: restarted } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(restarted);
  assert.equal(versionCards("New version").length, 1, "a restart re-posts nothing");
});

test("with a lost memory file the running version is taken as announced, and a newer one still catches up", async () => {
  const w = liveWorld("v-lost-", { initialized: false });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  const c1 = addCommit(w.repo, "AP-1", "# A thing\nIn one sentence: It does a thing.\nVersion: minor\n");
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }, { tagName: "v1.1.0", targetCommitish: c1 }]);
  w.running.sha = c0;

  await runOnce(config);
  assert.equal(hub.posts.length, 0, "the running version is silently taken as announced, no card");

  w.running.sha = c1;
  c.t = new Date(c.t.getTime() + 60_000);
  await runOnce(config);
  const cards = versionCards("New version");
  assert.equal(cards.length, 1, "the newer version catches up and posts once");
  assert.equal(embedOf(cards[0]).title, "New version: App 1.1.0");
  assert.equal(fieldsOf(cards[0]).Before, "1.0.0");
});

test("an app that goes back to an older running commit posts nothing", async () => {
  const w = liveWorld("v-regress-", { initialized: false });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  const c1 = addCommit(w.repo, "AP-1", "# A thing\nIn one sentence: It does a thing.\nVersion: minor\n");
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }, { tagName: "v1.1.0", targetCommitish: c1 }]);
  w.running.sha = c1;
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "baseline seeds v1.1.0 as announced");

  w.running.sha = c0;
  c.t = new Date(c.t.getTime() + 60_000);
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "going back to an older commit posts nothing");
});

test("with liveWithinMinutes set, a late version posts one red card then the normal card once it is up", async () => {
  const w = liveWorld("v-late-", { live: { name: "App", commit: ["printcommit"], url: "https://app.test", liveWithinMinutes: 45 }, initialized: false });
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  await runOnce(config);

  const c1 = addCommit(w.repo, "AP-1", "# A thing\nIn one sentence: It does a thing.\nVersion: minor\n");
  setPrs(w.gh, [mergedPr(2, "AP-1", c1, "AP-1: thing", "2026-12-21T09:00:00.000Z")]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);
  assert.equal(hub.posts.length, 0, "inside the window nothing is said");

  c.t = new Date("2026-12-21T09:50:00.000Z");
  await runOnce(config);
  const late = versionCards("Not up yet");
  assert.equal(late.length, 1, "one red late card");
  const post = late[0];
  assertCardShape(post, { color: RED });
  assert.equal(embedOf(post).title, "Not up yet: App 1.1.0");
  assert.deepEqual(fieldsOf(post), { Project: "App", Merged: stamp("2026-12-21T09:00:00.000Z"), "Still running": "1.0.0" });
  assert.deepEqual(wideFieldsOf(post), [
    "It was merged, but the app has not picked it up.",
    "[See the change](https://github.test/me/app/releases/tag/v1.1.0)",
  ]);

  c.t = new Date("2026-12-21T09:51:00.000Z");
  await runOnce(config);
  assert.equal(versionCards("Not up yet").length, 1, "the late card is not repeated");

  w.running.sha = c1;
  c.t = new Date("2026-12-21T09:52:00.000Z");
  await runOnce(config);
  assert.equal(versionCards("New version").length, 1, "the normal card follows once it is up");
});

test("with liveWithinMinutes unset, no late card is ever posted", async () => {
  const w = liveWorld("v-nolate-");
  const c = clock("2026-12-21T09:00:00.000Z");
  const { config } = baseConfig(w.home, w.seenFile, c, { runCommit: w.runCommit });
  const c0 = w.running.sha;
  setReleases(w.gh, [{ tagName: "v1.0.0", targetCommitish: c0 }]);
  await runOnce(config);
  const c1 = addCommit(w.repo, "AP-1", "# A thing\nIn one sentence: It does a thing.\nVersion: minor\n");
  setPrs(w.gh, [mergedPr(2, "AP-1", c1, "AP-1: thing", "2026-12-21T09:00:00.000Z")]);
  c.t = new Date(c.t.getTime() + 6 * 60_000);
  await runOnce(config);

  c.t = new Date("2026-12-21T15:00:00.000Z");
  await runOnce(config);
  assert.equal(versionCards("Not up yet").length, 0, "however long it waits, no late card");
});

test("repoWebUrl turns an https or a git@ remote into a web url", () => {
  assert.equal(repoWebUrl("https://github.com/me/app.git"), "https://github.com/me/app");
  assert.equal(repoWebUrl("git@github.com:me/app.git"), "https://github.com/me/app");
});
