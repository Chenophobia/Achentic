import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { openState } from "../../orchestrator/lib/state.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";
import { createMissionControl } from "../server.mjs";

function project(top, name, tickets) {
  const repo = join(top, "repos", name);
  const dir = join(top, "home", name);
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  mkdirSync(dir, { recursive: true });
  const git = (env, ...args) => execFileSync("git", args, { cwd: repo, env: { ...process.env, ...env } });
  git({}, "init", "-q", "-b", "main");
  git({}, "config", "user.name", "test");
  git({}, "config", "user.email", "test@localhost");
  for (const [id, filed, text] of tickets) {
    writeFileSync(join(repo, `tickets/ready/${id}.md`), text);
    const date = `2027-01-01T${filed}:00Z`;
    git({}, "add", "-A");
    git({ GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }, "commit", "-q", "-m", id);
  }
  writeFileSync(join(dir, "repo"), repo);
  writeFileSync(join(dir, "orchestrator.json"), '{"parallel":3}');
  writeFileSync(join(dir, "orchestrator.log"), "");
  return { repo, dir };
}

function twoProjects() {
  const top = tempDir("mc-queue-");
  const first = project(top, "first", [
    ["T-1", "09:00", "# Stuck one\n"],
    ["T-2", "10:00", "# Save cards to a file\n"],
    ["T-3", "12:00", "# Choose which deck to save\n\nDepends on: T-2\n"],
    ["T-4", "13:00", "# Keep the streak\n"],
  ]);
  const second = project(top, "second", [
    ["S-1", "14:00", "# The login page does not open\n\nBreaking: yes\n"],
    ["S-2", "11:00", "# Sort by amount\n"],
  ]);
  writeFileSync(join(second.repo, ".git/achentic-filed.json"), JSON.stringify({ tickets: [{ id: "S-9", number: 9, text: "# Remember the last deck\n", pr: 3, url: "u" }] }));
  writeFileSync(join(first.dir, "state.json"), JSON.stringify({ tickets: { "T-1": { status: "blocked", reason: "The gates failed" } }, days: {} }));
  writeFileSync(join(first.dir, "orchestrator.log"), "2027-01-01T13:00:00.000Z T-4 Keep the streak: started: Project first, branch agent/T-4\n2027-01-01T13:00:01.000Z T-4 Keep the streak: attempt 1 · building\n");
  mkdirSync(join(first.dir, "worktrees/T-4"), { recursive: true });
  openState(first.dir).lock({ run: true });
  return { home: join(top, "home"), claudeHome: join(top, "claude"), first, second };
}

async function served(config, use) {
  const server = createMissionControl(config);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/queue`;
  const ask = async (action, body, headers = {}) => {
    const post = { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) };
    const response = await fetch(action === undefined ? url : `${url}/${action}`, action === undefined ? { headers } : post);
    return { status: response.status, body: await response.json() };
  };
  try {
    await use(ask);
  } finally {
    server.close();
  }
}

const ids = (list) => list.map((one) => one.id);
const reasons = (board) => board.next.map((one) => `${one.id}: ${one.why}`);

test("one list over all projects: what needs a yes, what is being built and by whom, then what comes next and why", async () => {
  const { home, claudeHome } = twoProjects();
  await served({ home, claudeHome }, async (ask) => {
    const { body } = await ask();
    assert.deepEqual(body.yes.map((one) => `${one.project} ${one.id}: ${one.why}`), ["first T-1: Stuck: The gates failed", "second S-9: Waits for your yes"]);
    assert.deepEqual(body.building.map((one) => [one.project, one.id, one.agents.map((agent) => agent.name)]), [["first", "T-4", ["Builder"]]]);
    assert.deepEqual(ids(body.next), ["S-1", "T-2", "S-2", "T-3"]);
    assert.deepEqual(reasons(body), [
      "S-1: Waiting for a free place",
      "T-2: Waiting for a free place",
      "S-2: Waiting for a free place",
      'T-3: Waits for "Save cards to a file" (T-2)',
    ]);
    assert.deepEqual(body.projects.map((one) => [one.name, one.paused]), [["first", false], ["second", false]]);
  });
});

test("a paused project, a release that goes out first and a missing notes folder are given as the reason", async () => {
  const { home, claudeHome, first, second } = twoProjects();
  await served({ home, claudeHome }, async (ask) => {
    const paused = await ask("pause", { names: ["second"] });
    assert.equal(paused.status, 200);
    assert.deepEqual(reasons(paused.body).filter((line) => line.startsWith("S-")), ["S-1: Paused: this project is paused", "S-2: Paused: this project is paused"]);
    const release = openState(join(first.dir, "release"));
    release.lock();
    assert.deepEqual(reasons((await ask()).body).filter((line) => line.startsWith("T-")), ["T-2: A release goes out first", "T-3: A release goes out first"]);
    release.unlock();
    writeFileSync(join(second.dir, "waiting.json"), '{"reason":"notes folder"}');
    const resumed = await ask("resume", { names: ["second"] });
    assert.deepEqual(reasons(resumed.body).filter((line) => line.startsWith("S-")), ["S-1: Waiting for a free place", "S-2: Waiting for the notes folder"]);
  });
});

test("move up puts a ticket ahead of all but breaking bugs, refuses a locked one by name and moves both up in order", async () => {
  const { home, claudeHome } = twoProjects();
  await served({ home, claudeHome }, async (ask) => {
    assert.deepEqual(ids((await ask("up", { project: "second", ticket: "S-2" })).body.next), ["S-1", "S-2", "T-2", "T-3"]);
    const refused = await ask("up", { project: "first", ticket: "T-3" });
    assert.equal(refused.status, 400);
    assert.match(refused.body.error, /T-3 needs T-2 first/);
    const both = await ask("up", { project: "first", ticket: "T-3", both: true });
    assert.deepEqual(ids(both.body.next), ["S-1", "T-2", "T-3", "S-2"]);
    assert.deepEqual(both.body.next.map((one) => one.movedUp), [false, true, true, true]);
  });
  await served({ home, claudeHome }, async (ask) => assert.deepEqual(ids((await ask()).body.next), ["S-1", "T-2", "T-3", "S-2"]));
});

test("pause and resume take all, several or one ticket, and pauses are still there after a restart", async () => {
  const { home, claudeHome } = twoProjects();
  await served({ home, claudeHome }, async (ask) => {
    assert.deepEqual((await ask("pause", { names: ["first/T-2", "second"] })).body.paused, ["first/T-2", "second"]);
    assert.equal((await ask("pause", { names: [] })).status, 400);
    assert.equal((await ask("pause", { names: ["third"] })).status, 400);
    assert.equal((await ask("pause", { names: [["first"]] })).status, 400);
  });
  await served({ home, claudeHome }, async (ask) => {
    assert.equal(reasons((await ask()).body).find((line) => line.startsWith("T-2")), "T-2: Paused: this ticket is paused");
    assert.deepEqual((await ask("resume", { names: ["second"] })).body.paused, ["first/T-2"]);
    assert.deepEqual((await ask("pause", { names: ["all"] })).body.projects.map((one) => one.paused), [true, true]);
    assert.deepEqual((await ask("resume", { names: ["all"] })).body.paused, []);
    assert.equal((await ask("stop", {})).status, 404);
  });
});

test("the list and the three changes are behind the sign-in, and a view-only copy changes nothing", async () => {
  const { home, claudeHome } = twoProjects();
  const changes = [["pause", { names: ["all"] }], ["resume", { names: ["all"] }], ["up", { project: "second", ticket: "S-2" }]];
  await served({ home, claudeHome, token: "word" }, async (ask) => {
    assert.equal((await ask()).status, 401);
    for (const [action, body] of changes) assert.equal((await ask(action, body)).status, 401);
    assert.equal((await ask(undefined, undefined, { authorization: "Bearer word" })).status, 200);
  });
  await served({ home, claudeHome, viewOnly: true }, async (ask) => {
    for (const [action, body] of changes) assert.equal((await ask(action, body)).status, 403);
    assert.deepEqual((await ask()).body.paused, []);
  });
});
