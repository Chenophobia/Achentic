import assert from "node:assert/strict";
import { test } from "node:test";
import { createGithub, wrongLines } from "../src/github.mjs";

const project = { repo: "owner/app", base: "main" };
const pull = { branch: "agent/AP-1", title: "Change a", body: "" };
const reply = (status, body = "", headers = "") => ({
  code: status >= 400 ? 1 : 0,
  stdout: `HTTP/2.0 ${status}\n${headers}\r\n${body}`,
  stderr: "",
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
    if (calls.length === 1) return { code: 1, stdout: "", stderr: "connection reset by peer" };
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
    "      location: 'test/hub.test.mjs:5:1'",
    "      error: 'the request is missing'",
    "      ...",
  ];
  const passing = Array.from({ length: 200 }, (_, i) => `ok ${i + 4} - passing test`);
  const end = ["# fail 1", "##[error]Process completed with exit code 1."];
  const log = [...failure, ...passing, ...end].map((line) => `2027-01-02T12:00:00.000Z ${line}`);
  assert.deepEqual(wrongLines(log.join("\n")).split("\n"), [...failure, ...passing.slice(-59), ...end]);
  assert.deepEqual(wrongLines([...passing, ...end].join("\n")).split("\n"), [...passing.slice(-59), ...end]);
});
