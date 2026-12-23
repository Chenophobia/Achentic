import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { intake } from "../../intake/lib/issues.mjs";
import { request } from "../../orchestrator/lib/decisions.mjs";
import { runOnce } from "../../orchestrator/lib/pipeline.mjs";
import { publish, syncBase } from "../../orchestrator/lib/publish.mjs";
import { openState } from "../../orchestrator/lib/state.mjs";
import { collect } from "../../sensors/lib/errors.mjs";
import { check } from "../../sensors/lib/verify-live.mjs";
import { overview, tickets } from "../lib/data.mjs";
import { createMissionControl } from "../server.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const nowhere = "http://127.0.0.1:1";
const servers = [];

after(() => {
  for (const made of servers) made.close();
});

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function put(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function commit(repo, message) {
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", message);
}

function home({ records = {}, verdicts = [], started = "A-2" } = {}) {
  const root = mkdtempSync(join(tmpdir(), "mc-holders-"));
  const repo = join(root, "work/app");
  const dir = join(root, "home/app");
  put(join(repo, "tickets/ready/A-2.md"), "# Two\n");
  put(join(repo, "tickets/ready/A-3.md"), "# Three\n");
  for (const id of verdicts) put(join(repo, `docs/work/${id}/4-test/verdict.md`), "VERDICT: PASS\n");
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "t");
  git(repo, "config", "user.email", "t@localhost");
  commit(repo, "init");
  put(join(dir, "repo"), repo);
  put(join(dir, "state.json"), JSON.stringify({ tickets: records, days: {} }));
  const said = ["started: Project app", "attempt 1 · verdict PASS", "merging in pull request #9", "merged"];
  put(join(dir, "orchestrator.log"), said.map((text) => `2026-01-01T00:00:00.000Z ${started} Two: ${text}\n`).join(""));
  return { root, repo, dir, home: join(root, "home") };
}

function finished() {
  return home({ records: { "A-2": { status: "merged", branch: "agent/A-2" } }, verdicts: ["A-2"] });
}

function look(made) {
  const [seen] = overview(made.home, join(made.root, "claude"));
  return {
    tickets: tickets({ repo: made.repo, dir: made.dir }).map(({ id, status, phase }) => `${id} ${status} ${phase}`),
    run: seen.run.state,
    now: seen.now.map((entry) => entry.ticket),
  };
}

function watched(made) {
  const state = openState(made.dir);
  const seen = [];
  const lock = (...how) => {
    const held = state.lock(...how);
    if (held) seen.push(look(made));
    return held;
  };
  return { seen, state: { ...state, lock } };
}

const QUIET = { tickets: ["A-2 merged 5", "A-3 queued 0"], run: "stopped", now: [] };

const PROGRAMS = {
  "the live check": (repo, state) => check({ repo, url: nowhere, base: "main", command: "true", confirmations: 2, dailyCap: 2, timeoutMs: 5000 }, state),
  "the error sensor": (repo, state) => collect({ repo, url: nowhere, org: "o", project: "p", token: "t", base: "main", minEvents: 1, dailyCap: 2 }, state),
  "the issue intake": (repo, state) => intake({ repo, github: "owner/app", authors: ["owner"], label: "agent", api: nowhere, base: "main" }, state),
  "the publish step": (repo, state) => publish({ repo, base: "main", publish: "achentic-tickets" }, state),
  "the publish step bringing the base up to date": (repo, state) => syncBase({ repo, base: "main", publish: "achentic-tickets" }, state),
};

for (const [name, program] of Object.entries(PROGRAMS)) {
  test(`while ${name} holds the lock, a merged ticket stays Done and no run shows as at work`, async () => {
    const made = finished();
    assert.deepEqual(look(made), QUIET);
    const { seen, state } = watched(made);
    await program(made.repo, state).catch(() => {});
    assert.deepEqual(seen, [QUIET]);
  });
}

test("while `decide` holds the lock, a merged ticket stays Done and no run shows as at work", () => {
  const made = home({ records: { "A-2": { status: "merged" }, "A-3": { status: "review", branch: "agent/A-3", verdict: "PASS" } }, verdicts: ["A-2"] });
  git(made.repo, "switch", "-q", "-c", "agent/A-3");
  put(join(made.repo, "feature.txt"), "x");
  commit(made.repo, "feature");
  git(made.repo, "switch", "-q", "main");
  const out = join(made.root, "seen.json");
  const observer = join(made.root, "observe.mjs");
  put(observer, `import { writeFileSync } from "node:fs";
import { overview } from ${JSON.stringify(join(here, "../lib/data.mjs"))};
const [seen] = overview(${JSON.stringify(made.home)}, ${JSON.stringify(join(made.root, "claude"))});
writeFileSync(${JSON.stringify(out)}, JSON.stringify({ run: seen.run.state, now: seen.now.length, building: seen.tally.building ?? 0 }));
`);
  put(join(made.dir, "orchestrator.json"), JSON.stringify({ base: "main", gates: `node ${observer}` }));
  request(made.dir, "A-3", "merge");
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("ACHENTIC_")));
  const said = execFileSync(process.execPath, [join(here, "../../orchestrator/orchestrator.mjs"), "decide", "--repo", made.repo], { env: { ...env, ACHENTIC_HOME: made.home }, encoding: "utf8" });
  assert.match(said, /decisions applied: 1/);
  const seen = JSON.parse(readFileSync(out, "utf8"));
  assert.notEqual(seen.run, "building");
  assert.deepEqual({ now: seen.now, building: seen.building }, { now: 0, building: 0 });
});

test("while a run holds the lock, the project shows a run at work", async () => {
  const made = finished();
  const { seen, state } = watched(made);
  assert.equal(await runOnce({ repo: made.repo, base: "main", dailyCap: 0 }, state), "skipped");
  assert.deepEqual(seen, [{ ...QUIET, run: "building" }]);
});

test("everything the page gets is the same while a program that is not a run holds the lock, and a run still cannot take it", async () => {
  const made = finished();
  const server = createMissionControl({ home: made.home, claudeHome: join(made.root, "claude"), token: "" });
  servers.push(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const get = async (path) => (await fetch(`http://127.0.0.1:${server.address().port}${path}`)).json();
  const page = async () => {
    const { roles, total } = await get("/api/workforce");
    return { overview: await get("/api/overview"), tickets: await get("/api/apps/app/tickets"), roles, total };
  };
  const free = await page();
  assert.equal(free.overview[0].run.state, "stopped");
  const errand = openState(made.dir);
  assert.equal(errand.lock(), true);
  assert.deepEqual(await page(), free);
  assert.equal(openState(made.dir).lock({ run: true }), false);
  errand.unlock();
  writeFileSync(join(made.dir, "state.json"), JSON.stringify({ tickets: {}, days: {} }));
  mkdirSync(join(made.dir, "worktrees/A-3"), { recursive: true });
  const idle = await page();
  assert.equal(openState(made.dir).lock({ run: true }), true);
  const working = await page();
  assert.deepEqual([idle.total, working.total], [0, 2]);
  assert.equal(working.overview[0].run.state, "building");
});

const UNDER_A_RUN = {
  "its record says merged": () => home({ records: { "A-2": { status: "merged" } } }),
  "its record says rejected": () => home({ records: { "A-2": { status: "rejected" } } }),
  "its verdict file is on the base branch": () => home({ verdicts: ["A-2"] }),
};

for (const [why, make] of Object.entries(UNDER_A_RUN)) {
  for (const [where, arrange] of Object.entries({
    "nothing else points at it": () => {},
    "a checkout of it is left over": (made) => mkdirSync(join(made.dir, "worktrees/A-2"), { recursive: true }),
    "the clone is on its branch": (made) => git(made.repo, "switch", "-q", "-c", "agent/A-2"),
  })) {
    test(`a ticket is never building under a run when ${why} and ${where}`, () => {
      const made = make();
      arrange(made);
      put(join(made.dir, "lock/pid"), String(process.pid));
      const seen = look(made);
      assert.deepEqual(seen.now, []);
      assert.ok(seen.tickets.every((line) => !line.includes("building")), seen.tickets.join(", "));
    });
  }
}

test("a run's verdict committed only on the ticket's branch leaves it building until it is on the base branch", () => {
  const made = home({ started: "A-3" });
  git(made.repo, "switch", "-q", "-c", "agent/A-3");
  put(join(made.repo, "docs/work/A-3/4-test/verdict.md"), "VERDICT: PASS\n");
  commit(made.repo, "verdict");
  put(join(made.dir, "lock/pid"), String(process.pid));
  assert.deepEqual(look(made).now, ["A-3"]);
  assert.match(look(made).tickets[1], /^A-3 building/);
});
