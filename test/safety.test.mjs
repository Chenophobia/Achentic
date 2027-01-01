import assert from "node:assert/strict";
import { request } from "node:http";
import { spawn } from "node:child_process";
import { test } from "node:test";
import { createDoor } from "../src/door.mjs";
import { createPage } from "../src/server.mjs";
import { proofOf } from "../src/hub.mjs";
import { cleanEnv, family } from "../src/run.mjs";
import { until, workshop } from "./support.mjs";

const KEY = ["ghp", "_", "a8Xk29QmZp47LrTn63VbYw15HsDc80JfGe92"].join("");

async function refused(t, write, words) {
  const shop = workshop(t);
  const hub = shop.open();
  shop.plan("AP-1", { builder: [{ write }] });
  hub.add({ project: "app", text: "Change it" });
  await shop.worker(hub).start();
  const one = await shop.reaches(hub, "AP-1", "stopped");
  assert.match(one.stopReason, words);
  assert.equal(shop.github.pulls.length, 0);
  assert.equal(shop.git("branch", "--list", "agent/*"), "");
  return one;
}

test("a key in the code is found and never leaves the computer", async (t) => {
  const one = await refused(t, { "settings.js": `export const access = "${KEY}";\n` }, /keys and unsafe code/);
  assert.equal(JSON.stringify(one).includes(KEY), false);
});

test("unsafe code is found", (t) => refused(t, { "run.js": 'import { exec } from "node:child_process";\nexport const go = (req) => exec(`ls ${req.query.name}`);\n' }, /keys and unsafe code/));

test("mission control is closed to strangers, and agents and helper computers cannot decide", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  hub.add({ project: "app", text: "An idea", idea: true, by: "ai" });
  let admitted = "owner";
  const real = createDoor({ tailscale: async () => undefined, say: () => {} });
  const nobody = { recordOf: () => ({ list: [], held: [] }), liveOf: () => undefined, busy: new Map() };
  const openPage = async (door) => {
    const page = createPage({ home: shop.home, hub, door, releases: nobody, copies: { states: {} } });
    const port = await page.listen(0, "127.0.0.1");
    t.after(() => page.close());
    return (path, { body, headers = {}, host = `127.0.0.1:${port}` } = {}) => new Promise((resolve, reject) => {
      const asked = request({ port, host: "127.0.0.1", path, method: body ? "POST" : "GET", headers: { host, "content-type": "application/json", ...headers } }, (res) => res.resume().on("end", () => resolve(res.statusCode)));
      asked.on("error", reject).end(body && JSON.stringify(body));
    });
  };
  const yes = { act: "change", id: "AP-1", what: "yes" };
  const here = await openPage(real);
  assert.equal(await here("/state"), 200);
  assert.equal(await here("/state", { headers: { "cf-access-jwt-assertion": "a.b.c" } }), 403);
  assert.equal(await here("/state", { headers: { "x-forwarded-for": "100.64.0.9" } }), 403);
  assert.equal(await here("/state", { host: "evil.example.com" }), 403);
  assert.equal(await here("/do", { body: yes }), 403);
  const ask = await openPage({ admits: async () => admitted });
  assert.equal(await ask("/do", { body: yes, headers: { origin: "http://evil.example.com" } }), 403);
  assert.equal(await ask("/do", { body: yes, headers: { "content-type": "text/plain" } }), 403);
  const key = "a key of its own";
  assert.equal(await ask("/worker/join", { body: { name: "Windows PC", proof: proofOf(key) } }), 200);
  assert.equal(await ask("/worker/claim", { body: {}, headers: { authorization: "Bearer wrong" } }), 401);
  const keep = () => ask("/worker/keep", { body: {}, headers: { authorization: `Bearer ${key}` } });
  assert.equal(await keep(), 401);
  const allow = { act: "allow computer", ...hub.joining()[0] };
  assert.equal(await ask("/do", { body: { ...allow, code: "000000" } }), 400);
  assert.equal(await keep(), 401);
  assert.equal(await ask("/do", { body: allow }), 200);
  assert.equal(await keep(), 200);
  const added = { project: "app", text: "From the PC" };
  assert.equal(await ask("/worker/add", { body: added, headers: { authorization: "Bearer wrong" } }), 401);
  assert.equal(await ask("/worker/add", { body: added, headers: { authorization: `Bearer ${key}` } }), 200);
  assert.equal(hub.request("AP-2").status, "queued");
  assert.equal(await ask("/worker/change", { body: yes, headers: { authorization: `Bearer ${key}` } }), 401);
  assert.equal(await ask("/do", { body: yes }), 403);
  hub.dropMachine("windows-pc");
  admitted = "reader";
  assert.equal(await ask("/do", { body: yes }), 403);
  assert.equal(hub.request("AP-1").status, "idea");
  admitted = "owner";
  assert.equal(await ask("/do", { body: yes }), 200);
  assert.equal(hub.request("AP-1").status, "queued");
});

test("ending an agent never stops a program it did not start, and agents get no keys", async (t) => {
  const live = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { cwd: "/", stdio: "ignore" });
  const ours = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { cwd: "/", stdio: "ignore", detached: true });
  t.after(() => live.kill("SIGKILL"));
  await family(undefined, { root: ours.pid, since: Date.now() - 1000, known: [[live.pid, 1]] }).end();
  await until(() => ours.signalCode !== null || ours.exitCode !== null, "the agent's program ends");
  assert.equal(live.signalCode, null);
  process.env.ACHENTIC_DISCORD_WEBHOOK_URL = "x";
  process.env.SOME_TOKEN = "x";
  t.after(() => ["ACHENTIC_DISCORD_WEBHOOK_URL", "SOME_TOKEN"].forEach((name) => delete process.env[name]));
  const env = cleanEnv();
  assert.deepEqual([env.ACHENTIC_DISCORD_WEBHOOK_URL, env.SOME_TOKEN], [undefined, undefined]);
});
