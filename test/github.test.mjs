import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createGithub, wrongLines } from "../src/github.mjs";
import { createHub } from "../src/hub.mjs";

const project = { repo: "owner/app", base: "main" };
const pull = { branch: "agent/AP-1", title: "Change a", body: "" };
const reply = (status, body = "", headers = "") => ({
  code: status >= 400 ? 1 : 0,
  stdout: `HTTP/2.0 ${status}\n${headers}\r\n${body}`,
  stderr: "",
});

for (const [failure, first] of [
  ["a 503", reply(503)],
  ["an empty reply", reply(200)],
  ["broken JSON", reply(200, "{")],
  ["a lost connection", { code: 1, stdout: "", stderr: "http2: client connection lost" }],
]) {
  test(`account and commit lookups retry ${failure}`, async () => {
    const calls = new Map();
    const github = createGithub(undefined, async (_, args) => {
      const path = args[3];
      calls.set(path, (calls.get(path) ?? 0) + 1);
      if (calls.get(path) === 1) return first;
      return reply(200, path === "user" ? '{"id":7,"login":"fixture"}' : '{"sha":"head"}');
    });
    const [account, published] = await Promise.all([github.account(), github.hasCommit(project, "head")]);
    assert.deepEqual(account, { name: "fixture", email: "7+fixture@users.noreply.github.com" });
    assert.equal(published, true);
    assert.deepEqual([...calls.values()], [2, 2]);
  });
}

test("a missing commit lookup returns false without retrying", async () => {
  let attempts = 0;
  const github = createGithub(undefined, async () => attempts++ === 0 ? reply(404) : reply(200, '{"sha":"head"}'));
  assert.equal(await github.hasCommit(project, "head"), false);
  assert.equal(attempts, 1);
});

test("a failed-job rerun accepts an empty 201 and never resends a lost request", async () => {
  for (const [outcome, accepted] of [
    [reply(201), true],
    [reply(403), false],
    [reply(503), true],
  ]) {
    let posts = 0;
    const github = createGithub(undefined, async (_, args) => {
      assert.deepEqual(args.slice(1, 4), ["-X", "POST", "repos/owner/app/actions/runs/7/rerun-failed-jobs"]);
      posts += 1;
      return outcome;
    });
    assert.equal(await github.rerunFailed(project, 7, () => true), accepted);
    assert.equal(posts, 1);
  }
});

test("GitHub stops immediately when gh is signed out or missing", async () => {
  for (const outcome of [
    { code: 4, stdout: "", stderr: "not signed in" },
    { code: -1, stdout: "", stderr: "spawn gh ENOENT", spawnError: "ENOENT" },
  ]) {
    let attempts = 0;
    const github = createGithub(undefined, async () => attempts++ === 0 ? outcome : reply(200, '{"id":7,"login":"fixture"}'));
    assert.equal(await github.account(), undefined);
    assert.equal(attempts, 1);
  }
});

test("a Node test file timeout is shown even after a GitHub error annotation", () => {
  const failure = [
    "not ok 3 - test/copies.test.mjs",
    "  ---",
    "  failureType: 'testTimeoutFailure'",
    "  error: 'test timed out after 150000ms'",
    "  ...",
  ];
  const passing = Array.from({ length: 200 }, (_, i) => `ok ${i + 4} - passing test`);
  const marker = "##[error]An earlier step reported an error";
  assert.deepEqual(wrongLines([marker, ...failure, ...passing].join("\n")).split("\n"), [...failure, marker]);
});

function ticket(t, github, alerts) {
  const home = mkdtempSync(join(tmpdir(), "achentic-github-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const hub = createHub({ home, github, alerts });
  hub.store.projects.value.app = { ...project, key: "AP" };
  const one = hub.add({ project: "app", text: "Change a" });
  const { request } = hub.claim("builder", { ai: "claude" });
  return { hub, one, report: (kind) => hub.report("builder", { kind, request: one.id, claim: request.claim }) };
}

test("a closed pull request reply cannot bring back a dropped ticket", async (t) => {
  const failed = Promise.withResolvers();
  const sent = [];
  let reads = 0;
  const github = createGithub(async (_, { method }) => {
    if (method === "PATCH") return { state: "closed" };
    if (++reads === 1) {
      failed.resolve();
      throw Object.assign(new Error("lost reply"), { transient: true });
    }
    return { merged: false, state: "closed", head: { sha: "head" } };
  });
  const { hub, one, report } = ticket(t, github, { send: async (_, message) => sent.push(message) });
  one.pull = 7;
  await report("ready");
  const looking = hub.look();
  await failed.promise;
  hub.change(one.id, "drop");
  const steps = one.steps.length;
  await looking;
  assert.equal(reads, 2);
  assert.equal(one.status, "dropped");
  assert.equal(one.steps.length, steps);
  assert.deepEqual(sent, []);
});

for (const action of ["drop", "pause"]) test(`${action} blocks another pull request creation`, async (t) => {
  const failed = Promise.withResolvers();
  let posts = 0;
  const github = createGithub(async (_, { method }) => {
    if (method !== "POST") return [];
    if (++posts > 1) return { number: 7 };
    failed.resolve();
    throw Object.assign(new Error("lost reply"), { transient: true });
  });
  const { hub, one, report } = ticket(t, github);
  const opening = report("pushed");
  await failed.promise;
  hub.change(one.id, action);
  assert.deepEqual(await opening, { order: "leave" });
  assert.equal(one.status, action === "drop" ? "dropped" : "queued");
  assert.equal(one.pull, undefined);
  assert.equal(posts, 1);
});

for (const action of ["drop", "pause everything"]) test(`${action} blocks another merge attempt`, async (t) => {
  const failed = Promise.withResolvers();
  let puts = 0;
  const github = createGithub(async (path, { method }) => {
    if (method === "PUT") {
      if (++puts > 1) return { sha: "merged" };
      failed.resolve();
      throw Object.assign(new Error("lost reply"), { transient: true });
    }
    if (path.includes("/rules/")) return [];
    if (path.endsWith("check-runs?per_page=100")) return { check_runs: [{ name: "test", status: "completed", conclusion: "success" }] };
    return { merged: false, state: "open", mergeable_state: "clean", head: { sha: "head" } };
  });
  const { hub, one, report } = ticket(t, github);
  Object.assign(one, { pull: 7, head: "head", lane: "fast" });
  await report("ready");
  const looking = hub.look();
  await failed.promise;
  if (action === "drop") hub.change(one.id, "drop");
  else hub.set({ paused: true });
  await looking;
  assert.equal(one.status, action === "drop" ? "dropped" : "github");
  assert.equal(puts, 1);
});

for (const opened of [true, false]) {
  test(`an empty pull request reply when GitHub ${opened ? "opened it" : "did not open it"}`, async () => {
    const calls = [];
    let exists = false;
    const github = createGithub(undefined, async (_, args) => {
      const method = args[2];
      calls.push(method);
      if (method === "GET") return reply(200, exists ? '[{"number":7}]' : "[]");
      exists = opened;
      return calls.length === 2 ? reply(201) : reply(201, '{"number":7}');
    });
    assert.equal(await github.open(project, pull), 7);
    assert.deepEqual(calls, opened ? ["GET", "POST", "GET"] : ["GET", "POST", "GET", "POST"]);
  });
}

test("a lost merge reply is checked before any second merge", async () => {
  const calls = [];
  const github = createGithub(undefined, async (_, args) => {
    calls.push(args[2]);
    if (calls.length === 1) return { code: 1, stdout: "", stderr: "An existing connection was forcibly closed by the remote host" };
    if (calls.length === 2) return reply(502);
    return reply(200, '{"merged":true,"merge_commit_sha":"abc"}');
  });
  assert.equal(await github.merge(project, 7, "head", "Change a"), "abc");
  assert.deepEqual(calls, ["PUT", "GET", "GET"]);
});

test("GitHub retries unreadable replies and rate limits with a wait time", async () => {
  const replies = [
    reply(200, "{"),
    reply(403, "", "Retry-After: 0\r\n"),
    reply(200, "[]"),
  ];
  const github = createGithub(undefined, async () => replies.shift());
  assert.deepEqual(await github.asked(project), []);
  assert.equal(replies.length, 0);
});

for (const stderr of ["http2: client connection lost", "An established connection was aborted by the software in your host machine"]) {
  test(`GitHub retries ${stderr}`, async () => {
    let attempts = 0;
    const github = createGithub(undefined, async () => attempts++ === 0 ? { code: 1, stdout: "", stderr } : reply(200, "[]"));
    assert.deepEqual(await github.asked(project), []);
    assert.equal(attempts, 2);
  });
}

test("GitHub refusals are returned immediately even with an empty body", async () => {
  for (const status of [401, 403, 404, 422]) {
    let attempts = 0;
    const github = createGithub(undefined, async () => attempts++ === 0 ? reply(status) : reply(200, "[]"));
    await assert.rejects(github.asked(project), { status });
    assert.equal(attempts, 1);
  }
});

test("a failed Node test is shown even 200 lines before the end", () => {
  const failure = [
    "    not ok 3 - reads the saved request",
    "      ---",
    "      duration_ms: 0.7",
    "      type: 'test'",
    "      location: 'test/hub.test.mjs:5:1'",
    "      failureType: 'testCodeFailure'",
    "      error: |-",
    "        Expected values to be strictly equal:",
    "",
    "        2 !== 1",
    "",
    "      code: 'ERR_ASSERTION'",
    "      name: 'AssertionError'",
    "      expected: 1",
    "      actual: 2",
    "      ...",
  ];
  const passing = Array.from({ length: 200 }, (_, i) => `ok ${i + 4} - passing test`);
  const end = ["# fail 1", "##[error]Process completed with exit code 1."];
  const log = [...failure, ...passing, ...end].map((line) => `2027-01-02T12:00:00.000Z ${line}`);
  assert.deepEqual(wrongLines(log.join("\n")).split("\n"), [...failure, ...passing.slice(-59), ...end]);
  assert.deepEqual(wrongLines([...passing, ...end].join("\n")).split("\n"), [...passing.slice(-59), ...end]);
});
