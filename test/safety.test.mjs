import assert from "node:assert/strict";
import { request } from "node:http";
import { spawn } from "node:child_process";
import { test } from "node:test";
import { createDoor } from "../src/door.mjs";
import { createPage } from "../src/server.mjs";
import { proofOf } from "../src/hub.mjs";
import { cleanEnv, family } from "../src/run.mjs";
import { git } from "../src/git.mjs";
import { join } from "node:path";
import { existsSync, writeFileSync } from "node:fs";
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

test("a removed key never reaches GitHub in an earlier commit", async (t) => {
  const shop = workshop(t, { project: { gates: "" }, files: { "kept.exe": "MZ old\n" } });
  const hub = shop.open();
  const originalMain = shop.git("rev-parse", "main").trim();
  const tree = join(shop.home, "work", "app", "trees", "AP-1");
  shop.plan("AP-1", { builder: [
    { write: { "settings.js": `export const access = "${KEY}";\n`, "work.txt": "keep this\n", "download.txt": "small\n", "tool": "notes\n" }, waitFor: "main-moved" },
    { write: { "settings.js": "export const access = process.env.APP_ACCESS;\n", "kept.exe": "MZ changed\n" }, saveFiles: ["settings.js"], remove: ["renamed.txt", "wide.txt"], commit: false },
  ] });
  hub.add({ project: "app", text: "Change it" });
  await shop.worker(hub).start();
  await until(() => existsSync(join(shop.agents, "AP-1.waits")), "the first commit exists");
  const unsafe = await git(tree, "rev-parse", "HEAD:settings.js");
  writeFileSync(join(tree, "wide.txt"), Buffer.from(`\uFEFF${KEY}\r\n`, "utf16le"));
  await git(tree, "add", "--", "wide.txt");
  await git(tree, "commit", "-qm", "Add encoded text");
  const wide = await git(tree, "rev-parse", "HEAD:wide.txt");
  await git(tree, "mv", "settings.js", "renamed.txt");
  await git(tree, "commit", "-qm", "Rename text");
  writeFileSync(join(tree, "download.txt"), Buffer.alloc(5_000_001));
  writeFileSync(join(tree, "tool"), Buffer.from([0x7f, 0x45, 0x4c, 0x46]));
  await git(tree, "add", "--", "tool");
  writeFileSync(join(tree, "large file.txt"), Buffer.alloc(5_000_001));
  writeFileSync(join(tree, "tool[1]"), Buffer.from([0x7f, 0x45, 0x4c, 0x46]));
  await git(tree, "--literal-pathspecs", "add", "--", "tool[1]");
  shop.commit("readme.txt", "main moved\n");
  const main = shop.git("rev-parse", "main").trim();
  writeFileSync(join(shop.agents, "main-moved"), "");
  const one = await shop.reaches(hub, "AP-1", "merged");
  assert.throws(() => shop.git("cat-file", "-e", unsafe));
  assert.throws(() => shop.git("cat-file", "-e", wide));
  assert.equal(shop.git("show", "-s", "--format=%P", one.head).trim(), `${originalMain} ${main}`);
  assert.match(shop.calls().find(({ role, turn }) => role === "builder" && turn === 1).prompt, /keys\/github in wide\.txt/);
  assert.equal(shop.main("work.txt"), "keep this\n");
  assert.equal(shop.main("settings.js"), "export const access = process.env.APP_ACCESS;\n");
  assert.equal(shop.main("kept.exe"), "MZ changed\n");
  assert.equal(shop.git("log", one.head, "--format=%H", "--", "large file.txt", ":(literal)tool[1]"), "");
  assert.equal(shop.main("download.txt"), "small\n");
  assert.equal(shop.main("tool"), "notes\n");
  for (const name of ["large file.txt", "tool[1]", "download.txt", "tool"]) {
    assert.equal(one.activity.steps.filter(({ text }) => text === `Achentic left "${name}" out of the save.`).length, 1);
  }
});

test("unsafe code is found", (t) => refused(t, { "run.js": 'import { exec } from "node:child_process";\nexport const go = (req) => exec(`ls ${req.query.name}`);\n' }, /keys and unsafe code/));

test("mission control is closed to strangers, and only joined computers can steer", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  hub.add({ project: "app", text: "An idea", idea: true, by: "ai" });
  let admitted = "owner";
  const real = createDoor({ tailscale: async () => undefined, say: () => {} });
  const nobody = { recordOf: () => ({ list: [], held: [] }), liveOf: () => undefined, busy: new Map(), also: new Map() };
  const openPage = async (door) => {
    const page = createPage({ home: shop.home, hub, door, releases: nobody, copies: { states: {} } });
    const port = await page.listen(Number(process.env.PORT) || 0, "127.0.0.1");
    t.after(() => page.close());
    const ask = (path, { body, headers = {}, host = `127.0.0.1:${port}`, json = false } = {}) => new Promise((resolve, reject) => {
      const asked = request({ port, host: "127.0.0.1", path, method: body ? "POST" : "GET", headers: { host, "content-type": "application/json", ...headers } }, (res) => {
        if (!json) return res.resume().on("end", () => resolve(res.statusCode));
        res.on("error", reject);
        const parts = [];
        res.on("data", (part) => parts.push(part)).on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(parts).toString("utf8") }));
      });
      asked.on("error", reject).end(body && JSON.stringify(body));
    });
    return { ask, close: page.close };
  };
  const yes = { act: "change", id: "AP-1", what: "yes" };
  const { ask: here, close } = await openPage(real);
  assert.equal(await here("/state"), 200);
  assert.equal(await here("/state", { headers: { "cf-access-jwt-assertion": "a.b.c" } }), 403);
  assert.equal(await here("/state", { headers: { "x-forwarded-for": "100.64.0.9" } }), 403);
  assert.equal(await here("/state", { host: "evil.example.com" }), 403);
  assert.equal(await here("/do", { body: yes }), 403);
  close();
  const { ask } = await openPage({ admits: async () => admitted });
  assert.equal(await ask("/do", { body: yes, headers: { origin: "http://evil.example.com" } }), 403);
  assert.equal(await ask("/do", { body: yes, headers: { "content-type": "text/plain" } }), 403);
  const key = "a key of its own";
  assert.equal(await ask("/worker/join", { body: { name: "Windows PC", proof: proofOf(key) } }), 200);
  assert.equal(await ask("/worker/claim", { body: {}, headers: { authorization: "Bearer wrong" } }), 401);
  const keep = () => ask("/worker/keep", { body: {}, headers: { authorization: `Bearer ${key}` } });
  const steer = (call, body, auth = key) => ask(`/worker/${call}`, { body, headers: { authorization: `Bearer ${auth}` } });
  const commands = [
    ["add", { project: "app", text: "An unwanted request" }],
    ["change", { id: "AP-1", what: "yes" }],
    ["pause", { target: "everything", paused: true }],
    ["release", { project: "app" }],
    ["back", { project: "app" }],
  ];
  assert.equal(await keep(), 401);
  for (const [call, body] of commands) assert.equal(await steer(call, body), 401);
  assert.equal(hub.request("AP-1").status, "idea");
  assert.equal(hub.store.settings.value.paused, false);
  const allow = { act: "allow computer", ...hub.joining()[0] };
  assert.equal(await ask("/do", { body: { ...allow, code: "000000" } }), 400);
  assert.equal(await keep(), 401);
  assert.equal(await ask("/do", { body: allow }), 200);
  assert.equal(await keep(), 200);
  const added = { project: "app", text: "From the PC" };
  assert.equal(await ask("/worker/add", { body: added, headers: { authorization: "Bearer wrong" } }), 401);
  assert.equal(await ask("/worker/add", { body: added, headers: { authorization: `Bearer ${key}` } }), 200);
  assert.equal(hub.request("AP-2").status, "queued");
  admitted = "reader";
  assert.equal(await ask("/do", { body: yes }), 403);
  assert.equal(await steer("change", { id: "AP-1", what: "yes", from: "Someone else" }, "wrong"), 401);
  assert.equal(await steer("change", { id: "AP-1", what: "yes", from: "Someone else" }), 200);
  assert.equal(hub.request("AP-1").status, "queued");
  assert.equal(hub.request("AP-1").steps.at(-1).from, "A command");
  const pause = { target: "AP-1", paused: true, note: "Check the wording first." };
  assert.equal(await steer("pause", { ...pause, from: "Claude" }), 200);
  assert.equal(hub.request("AP-1").steps.at(-1).who, "Claude");
  admitted = "owner";
  assert.equal(await ask("/do", { body: { ...yes, what: "resume", from: "Claude" } }), 200);
  assert.equal(hub.request("AP-1").steps.at(-1).from, "Mission control");
  assert.equal(await steer("pause", { ...pause, from: "Mission control" }), 400);
  assert.equal(hub.request("AP-1").paused, false);
  assert.equal(await steer("pause", { ...pause, ownerAsked: true }), 200);
  assert.equal(await steer("pause", { ...pause, paused: false }), 200);
  const claim = () => ask("/worker/claim", { body: { ai: "claude" }, headers: { authorization: `Bearer ${key}` }, json: true });
  assert.equal(await steer("pause", { target: "everything", paused: true }), 200);
  for (let poll = 0; poll < 2; poll++) {
    const result = await claim();
    assert.equal(result.status, 200);
    assert.equal(JSON.parse(result.body).answer, undefined);
  }
  assert.equal(await steer("pause", { target: "everything", paused: false }), 200);
  assert.equal(JSON.parse((await claim()).body).answer.request.status, "working");
  admitted = "owner";
  const remove = () => ask("/do", { body: { act: "remove computer", id: allow.id } });
  assert.equal(await remove(), 400);
  assert.equal(await keep(), 200);
  const later = Date.now() + 120_000;
  t.mock.method(Date, "now", () => later);
  assert.equal(await remove(), 200);
  for (const [call, body] of commands) assert.equal(await steer(call, body), 401);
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
