import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import { createAlerts } from "../src/alerts.mjs";
import { createGithub } from "../src/github.mjs";
import { createReleases } from "../src/release.mjs";
import { until, workshop } from "./support.mjs";

async function shopWithLiveApp(t) {
  const shop = workshop(t);
  const running = join(shop.root, "running-commit");
  const server = createServer((_, res) => res.end("ok"));
  await new Promise((resolve) => server.listen(Number(process.env.PORT ?? 0), "127.0.0.1", resolve));
  t.after(() => server.close());
  const first = shop.git("rev-parse", "main").trim();
  writeFileSync(running, first);
  const script = join(shop.root, "deploy.mjs");
  const broken = join(shop.root, "broken");
  writeFileSync(script, `import { existsSync, readFileSync, writeFileSync } from "node:fs";\nconst commit = process.argv[3];\nif (existsSync(${JSON.stringify(broken)}) && readFileSync(${JSON.stringify(broken)}, "utf8") === process.argv[2]) { console.error("it does not start"); process.exit(1); }\nwriteFileSync(${JSON.stringify(running)}, commit);\n`);
  const project = { live: { commit: [process.execPath, "-p", `require("fs").readFileSync(${JSON.stringify(running)}, "utf8")`], url: `http://127.0.0.1:${server.address().port}`, deploy: [process.execPath, script], liveWithinMinutes: 1 } };
  const file = join(shop.home, "projects.json");
  const all = JSON.parse(readFileSync(file, "utf8"));
  Object.assign(all.app, project);
  writeFileSync(file, JSON.stringify(all));
  const hub = shop.open();
  const copies = { newest: async () => shop.git("rev-parse", "main").trim() };
  const releases = createReleases({ home: shop.home, hub, github: createGithub(shop.github.api), copies, alerts: { send: async (_, message) => void shop.sent.push(message) }, everyMs: 20 });
  const merge = async (id, name, more) => {
    shop.plan(id, { builder: [{ title: `Made ${name}`, write: { [`${name}.txt`]: `${name}\n` } }], ...more });
    hub.add({ project: "app", text: name });
    return shop.reaches(hub, id, "merged");
  };
  return { ...shop, hub, releases, merge, broken, first, live: () => readFileSync(running, "utf8") };
}

test("a ticket process started during a release command can finish", async (t) => {
  const shop = workshop(t);
  const ticket = join(shop.home, "work", "app", "trees", "AP-1");
  mkdirSync(ticket, { recursive: true });
  const ready = join(shop.root, "release-ready");
  const finish = join(shop.root, "release-finish");
  const commit = shop.git("rev-parse", "main").trim();
  const script = `
    const { existsSync, readdirSync, writeFileSync } = require("node:fs");
    const [ready, finish, commit] = process.argv.slice(1);
    writeFileSync(ready, JSON.stringify({ cwd: process.cwd(), entries: readdirSync(".") }));
    const timer = setInterval(() => {
      if (!existsSync(finish)) return;
      clearInterval(timer);
      console.log(commit);
    }, 20);
  `;
  const hub = shop.open();
  const releases = createReleases({ home: shop.home, hub });
  const project = { ...hub.project("app"), live: { commit: [process.execPath, "-e", script, ready, finish, commit] } };
  const looking = releases.look(project);
  let child;
  let exited;
  try {
    await until(() => existsSync(ready) && readFileSync(ready, "utf8"), "the release command");
    child = spawn(process.execPath, ["-e", "process.stdin.resume()"], { cwd: ticket, stdio: ["pipe", "ignore", "ignore"] });
    exited = once(child, "exit");
    await once(child, "spawn");
  } finally {
    writeFileSync(finish, "");
    try {
      await looking;
    } finally {
      child?.stdin.end();
    }
  }
  assert.deepEqual(await exited, [0, null], "the release command stopped the ticket");
  const { cwd, entries } = JSON.parse(readFileSync(ready, "utf8"));
  assert.deepEqual(entries, [], "the release command must start in an empty folder");
  assert.equal(existsSync(cwd), false, "the release command left its folder behind");
});

test("nothing goes live or is deleted without the owner's yes, and small changes are looked at first", async (t) => {
  const shop = await shopWithLiveApp(t);
  await shop.worker(shop.hub).start();
  await shop.merge("AP-1", "one");
  shop.git("update-ref", "refs/heads/main", shop.git("commit-tree", "main^{tree}", "-p", "main", "-m", "Put in by hand").trim());
  assert.equal(shop.live(), shop.first);
  const idea = shop.hub.add({ project: "app", text: "Tidy up", idea: true, by: "ai" });
  await shop.merge("AP-3", "three");
  assert.equal(shop.hub.request(idea.id).status, "idea");
  assert.equal(shop.calls().some((one) => one.role === "checker"), false);
  await shop.releases.look(shop.hub.project("app"));
  assert.deepEqual(shop.releases.also.get("app"), ["Put in by hand"]);
  const { version, notes } = await shop.releases.release("app");
  assert.equal(version, "1.0.0");
  assert.match(notes, /Made one[\s\S]*Put in by hand/);
  assert.deepEqual(shop.releases.also.get("app"), []);
  assert.equal(shop.live(), shop.git("rev-parse", "main").trim());
  const looked = shop.calls().filter((one) => one.role === "checker");
  assert.equal(looked.length, 1);
  assert.match(looked[0].prompt, /Made one[\s\S]*Made three/);
});

test("a version that does not start is replaced by the one before, and going back keeps what was taken back out", async (t) => {
  const shop = await shopWithLiveApp(t);
  const worker = shop.worker(shop.hub);
  await worker.start();
  await shop.merge("AP-1", "one");
  await shop.releases.release("app");
  const good = shop.live();
  await shop.merge("AP-2", "two");
  writeFileSync(shop.broken, "1.1.0");
  await assert.rejects(shop.releases.release("app"), /did not start\. The version before it runs again/);
  assert.equal(shop.live(), good);
  const { version } = await shop.releases.release("app", { level: "fix" });
  assert.equal(version, "1.1.1");
  assert.notEqual(shop.live(), good);
  await shop.releases.back("app");
  assert.equal(shop.live(), good);
  await shop.merge("AP-3", "three");
  await assert.rejects(shop.releases.release("app"), /taken back[\s\S]*AP-2/);
  assert.equal(shop.live(), good);
  await shop.releases.release("app", { withHeld: true });
  assert.equal(shop.live(), shop.git("rev-parse", "main").trim());
  assert.equal(existsSync(shop.home), true);
});

test("a message reaches the project's own Discord channel", async () => {
  const sent = [];
  const fetcher = async (url, { body }) => (sent.push([url, JSON.parse(body)]), { ok: true });
  const alerts = createAlerts({ env: { ACHENTIC_DISCORD_WEBHOOK_URL: "all", ACHENTIC_DISCORD_WEBHOOK_URL_MY_APP: "own" }, fetcher });
  await alerts.send({ id: "app", name: "App", repo: "t/my-app" }, { title: "AP-1: is stuck", text: "why", colour: "red" });
  await alerts.send({ id: "b", name: "B", repo: "t/b" }, { title: "x" });
  assert.deepEqual(sent.map(([url, { embeds }]) => [url, embeds[0].title]), [["own", "AP-1: is stuck"], ["all", "x"]]);
});
