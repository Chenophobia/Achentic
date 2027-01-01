import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { request as send } from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import { createDoor } from "../lib/door.mjs";
import { originOf } from "../lib/origin.mjs";
import { createMissionControl } from "../server.mjs";
import { buildDemoHome } from "./support/demo-home.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

test("where a request came from is told in words that hold no address and no name line", () => {
  const near = { remoteAddress: "127.0.0.1", localAddress: "127.0.0.1" };
  const far = { remoteAddress: "100.64.0.7", localAddress: "100.64.0.1" };
  const from = (socket, agent, headers = {}) => originOf({ socket, headers: { "user-agent": agent, ...headers } });
  assert.equal(from(far, PHONE), "another device, Safari on a phone");
  assert.equal(from(near, PHONE, { "x-forwarded-for": "100.64.0.7" }), "another device, Safari on a phone");
  assert.equal(from(near, "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36"), "this machine, Chrome on a computer");
  assert.equal(from(near, "Mozilla/5.0 (X11) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/141.0 Safari/537.36"), "this machine, a headless browser");
  assert.equal(from(near, "curl/8.7.1"), "this machine, a command line program");
  assert.equal(from(near, undefined), "this machine, a program that does not name itself");
  assert.equal(from(near, "Secret-Box-of-Yao/1"), "this machine, another program");
});

test("the page's server logs a decision request at once and files where it came from", async () => {
  const root = tempDir("mc-origin-");
  const { home, claudeHome } = buildDemoHome(root);
  const dir = join(home, "learn-japanese");
  const tailscale = async () => ({ BackendState: "Running", Self: { TailscaleIPs: ["100.64.0.1"] } });
  const door = createDoor({ interfaces: () => ({ utun4: [{ address: "100.64.0.1" }] }), tailscale });
  const server = createMissionControl({ home, claudeHome, token: "", door, applyDecisions: false, minFreeGb: 0.001 });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const status = await new Promise((resolve, reject) => {
      const post = send({ host: "127.0.0.1", port: server.address().port, method: "POST", path: "/api/apps/learn-japanese/tickets/LJA-5/decision", headers: { "content-type": "application/json", "user-agent": PHONE, "x-forwarded-for": "100.64.0.7", "tailscale-user-login": "owner@example.com" } }, (answer) => {
        answer.resume();
        resolve(answer.statusCode);
      });
      post.on("error", reject);
      post.end(JSON.stringify({ action: "restart", note: "again" }));
    });
    assert.equal(status, 202);
  } finally {
    server.close();
  }
  const log = readFileSync(join(dir, "orchestrator.log"), "utf8");
  const filed = readFileSync(join(dir, "decisions", "LJA-5.json"), "utf8");
  assert.match(log, /LJA-5: restart asked, with a note, from another device, Safari on a phone\n/);
  assert.equal(JSON.parse(filed).from, "another device, Safari on a phone");
  for (const text of [log, filed]) assert.doesNotMatch(text, /100\.64|Mozilla|iPhone/);
});
