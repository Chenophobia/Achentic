import assert from "node:assert/strict";
import { test } from "node:test";
import { notify } from "../lib/notify.mjs";

test("notify logs the title alone, the title with the first line of a body, and never throws", async () => {
  const lines = [];
  const state = { log: (line) => lines.push(line) };

  await notify({ discordUrl: "http://127.0.0.1:1/hook" }, state, "app 001-x: attempt 1 · gates passed");
  assert.equal(lines[0], "app 001-x: attempt 1 · gates passed");

  await notify({ discordUrl: "http://127.0.0.1:1/hook" }, state, "app 001-x: blocked", `first line\n${"line\n".repeat(30)}`);
  assert.equal(lines[1], "app 001-x: blocked: first line");

  await notify({}, state, "no webhook set");
  assert.equal(lines[2], "no webhook set");

  assert.equal(lines.length, 3);
});
