import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { createMissionControl } from "../server.mjs";

const servers = [];
let base;
let tokenless;
let asked = [];

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

async function serve(handler) {
  const made = createServer(handler);
  await new Promise((resolve) => made.listen(0, "127.0.0.1", resolve));
  servers.push(made);
  return `http://127.0.0.1:${made.address().port}`;
}

function reply(res, status, body, type = "application/json") {
  res.writeHead(status, { "content-type": type });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
}

function kuma(req, res) {
  asked.push(req.url);
  const beats = [["10:00", 1], ["10:01", 1], ["10:02", 0], ["10:03", 1], ["10:04", 1]].map(([time, status]) => ({ status, time: `2026-12-14 ${time}:00.000`, msg: "", ping: 12 }));
  const pages = {
    "/api/status-page/notes": { publicGroupList: [{ name: "Apps", monitorList: [{ id: 1, name: "notes public" }] }] },
    "/api/status-page/heartbeat/notes": { heartbeatList: { 1: beats }, uptimeList: { "1_24": 0.8 } },
  };
  if (pages[req.url]) return reply(res, 200, pages[req.url]);
  const badge = req.url.match(/^\/api\/badge\/1\/uptime\/(\d+)$/)?.[1];
  if (badge) return reply(res, 200, `<svg><title>Uptime (${badge}h): ${badge === "168" ? "99.50" : "100.0"}%</title></svg>`, "image/svg+xml");
  return reply(res, 404, { ok: false, msg: "Status Page Not Found" });
}

function glitchtip(req, res) {
  if (req.headers.authorization !== "Bearer tracker-secret") return reply(res, 401, { detail: "no" });
  if (!req.url.startsWith("/api/0/projects/org1/notes/issues/")) return reply(res, 404, { detail: "no" });
  return reply(res, 200, [
    { id: "12", shortId: "NOTES-2", title: "RangeError: bad", culprit: "GET /api/x", count: "7", firstSeen: "2026-12-13T09:00:00Z", lastSeen: "2026-12-14T09:00:00Z", status: "unresolved", level: "error" },
    { id: "13", shortId: "NOTES-3", title: "New one", culprit: "", count: "1", firstSeen: "2026-12-14T08:00:00Z", lastSeen: "2026-12-14T08:00:00Z", status: "unresolved", level: "error" },
  ]);
}

function project(home, work, name, files, extra = {}) {
  const repo = join(work, name);
  const dir = join(home, name);
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(repo, "README.md"), "app\n");
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(repo, path, ".."), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "t");
  git(repo, "config", "user.email", "t@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  writeFileSync(join(dir, "repo"), repo);
  writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: {}, days: {} }));
  for (const [file, text] of Object.entries(extra)) writeFileSync(join(dir, file), typeof text === "string" ? text : JSON.stringify(text));
}

before(async () => {
  const root = mkdtempSync(join(tmpdir(), "mc-watch-"));
  const home = join(root, "home");
  const work = join(root, "work");
  const kumaUrl = await serve(kuma);
  const trackerUrl = await serve(glitchtip);
  const closed = await serve(() => {});
  servers.pop().close();
  project(home, work, "notes", {
    "tickets/ready/NOT-1.md": "# Live error: TypeError: x is undefined\n",
    "tickets/ready/NOT-2.md": "# Live error: RangeError: bad\n",
    "tickets/ready/NOT-3.md": "# Live check failing: add-delete\n",
    "tickets/ready/NOT-4.md": "# Dark mode\n",
    "docs/verdicts/verdict-NOT-1.md": "VERDICT: PASS\n",
  }, {
    "monitoring.json": { uptime: { url: `${kumaUrl}/`, statusPage: "Notes" }, errors: { url: trackerUrl, org: "org1", project: "notes" } },
    "sensor-errors.json": { seen: { 11: { ticket: "NOT-1", since: "2026-12-01T10:00:00Z", resolved: true }, 12: { ticket: "NOT-2", since: "2026-12-13T10:00:00Z" } }, days: {}, down: false },
    "sensor-verify.json": { streak: 2, down: false, open: { abc123: { ticket: "NOT-3", seen: 3, since: "2026-12-14T07:00:00Z" } }, days: {} },
    "orchestrator.log": [
      "2026-12-14T06:00:00.000Z sensor: add-delete failed (1 in a row): note did not appear",
      "2026-12-14T06:00:01.000Z sensor: suspect",
      "2026-12-14T07:00:00.000Z sensor: add-delete failed (2 in a row): note did not appear",
      "2026-12-14T07:00:01.000Z sensor: ticket",
      "2026-12-14T08:00:00.000Z sensor errors: ok",
    ].join("\n"),
  });
  project(home, work, "bare", { "tickets/ready/BAR-1.md": "# Something\n" });
  project(home, work, "gone", {}, { "monitoring.json": { uptime: { url: closed, statusPage: "gone" }, errors: { url: trackerUrl, org: "org1", project: "elsewhere" } } });
  project(home, work, "typo", {}, { "monitoring.json": "{ not json" });
  const config = { home, claudeHome: join(root, "claude"), token: "", monitoringTtlMs: 0 };
  const made = createMissionControl({ ...config, glitchtipToken: "tracker-secret" });
  const plain = createMissionControl({ ...config, glitchtipToken: "" });
  for (const server of [made, plain]) {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    servers.push(server);
  }
  base = `http://127.0.0.1:${made.address().port}`;
  tokenless = `http://127.0.0.1:${plain.address().port}`;
});

after(() => {
  for (const server of servers) server.close();
});

const watch = async (app, at = base) => (await fetch(`${at}/api/apps/${app}/monitoring`)).json();

test("monitoring shows uptime, history and percentages from the uptime check", async () => {
  const { uptime } = await watch("notes");
  assert.equal(uptime.state, "ok");
  const [monitor] = uptime.monitors;
  assert.equal(monitor.name, "notes public");
  assert.equal(monitor.status, "up");
  assert.equal(monitor.since, "2026-12-14T10:03:00.000Z");
  assert.equal(monitor.checkedAt, "2026-12-14T10:04:00.000Z");
  assert.deepEqual(monitor.history.map((beat) => beat.status), ["up", "up", "down", "up", "up"]);
  assert.deepEqual(monitor.uptime, { day: 0.8, week: 0.995, month: 1 });
  assert.ok(asked.includes("/api/status-page/notes"), "the status page slug is lower-cased as Uptime Kuma does");
});

test("every bug and error is listed with its count, last seen and the tickets it became", async () => {
  const report = await watch("notes");
  const bugs = Object.fromEntries(report.bugs.map((bug) => [bug.id, bug]));
  assert.equal(bugs["12"].count, 7);
  assert.equal(bugs["12"].lastSeen, "2026-12-14T09:00:00Z");
  assert.equal(bugs["12"].where, "GET /api/x");
  assert.deepEqual(bugs["12"].tickets.map((item) => [item.id, item.status]), [["NOT-2", "queued"]]);
  assert.equal(bugs["12"].open, true);
  assert.deepEqual(bugs["13"].tickets, []);
  assert.deepEqual(bugs["11"].tickets.map((item) => [item.id, item.status]), [["NOT-1", "merged"]]);
  assert.equal(bugs["11"].open, false);
  assert.equal(bugs["11"].title, "TypeError: x is undefined");
  assert.equal(bugs["add-delete"].source, "live");
  assert.equal(bugs["add-delete"].count, 2);
  assert.equal(bugs["add-delete"].lastSeen, "2026-12-14T07:00:00.000Z");
  assert.deepEqual(bugs["add-delete"].tickets.map((item) => item.id), ["NOT-3"]);
  assert.equal(report.bugs.at(-1).id, "11", "closed bugs come last");
  assert.equal(report.bugs.some((bug) => bug.tickets.some((item) => item.id === "NOT-4")), false);
  assert.deepEqual(report.liveCheck, { state: "ok", down: false, streak: 2, lastRun: { at: "2026-12-14T07:00:01.000Z", result: "ticket" } });
  assert.deepEqual(report.errors.lastRun, { at: "2026-12-14T08:00:00.000Z", result: "ok" });
});

test("a project with no sensors set up says so instead of failing", async () => {
  const report = await watch("bare");
  assert.equal(report.settings.found, false);
  assert.match(report.settings.file, /bare[/\\]monitoring\.json$/);
  assert.equal(report.uptime.state, "unset");
  assert.equal(report.errors.state, "unset");
  assert.equal(report.liveCheck.state, "unset");
  assert.deepEqual(report.bugs, []);
  const typo = await watch("typo");
  assert.equal(typo.settings.broken, true);
  assert.equal(typo.uptime.state, "unset");
});

test("sensors that do not answer, or a missing token, are reported and the tickets still show", async () => {
  const gone = await watch("gone");
  assert.equal(gone.uptime.state, "unreachable");
  assert.equal(gone.errors.state, "unreachable");
  assert.match(gone.errors.message, /answered 404/);
  const noToken = await watch("notes", tokenless);
  assert.equal(noToken.errors.state, "no-token");
  assert.equal(noToken.uptime.state, "ok");
  const remembered = Object.fromEntries(noToken.bugs.map((bug) => [bug.id, bug]));
  assert.deepEqual(Object.keys(remembered).sort(), ["11", "12", "add-delete"]);
  assert.deepEqual(remembered["12"].tickets.map((item) => item.id), ["NOT-2"]);
  assert.equal(remembered["12"].title, "RangeError: bad");
});
