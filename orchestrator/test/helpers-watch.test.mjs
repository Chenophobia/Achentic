import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runOnce } from "../lib/alerts.mjs";
import { answersOf, wake } from "../lib/helpers.mjs";
import { addApp, git, helperWorld, put, until } from "./helpers-harness.mjs";

const FAKE_GH = join(dirname(fileURLToPath(import.meta.url)), "fake-gh.mjs");
const START = Date.parse("2026-12-23T08:00:00.000Z");

function minutes(count) {
  return new Date(START + count * 60_000);
}

function publishedApp(world, name, branch, options) {
  const origin = join(world.root, "origins", `${name}.git`);
  const app = addApp(world, name, { origin, ...options });
  git(world.root, "init", "-q", "--bare", "-b", branch, origin);
  git(app.repo, "push", "-q", "origin", `main:${branch}`);
  return app;
}

function pull(number, id, base, title, at) {
  return { number, state: "MERGED", headRefName: `agent/${id}`, baseRefName: base, title: `${id}: ${title}`, url: `https://github.test/pull/${number}`, mergedAt: minutes(at).toISOString() };
}

function setState(app, tickets) {
  put(join(app.dir, "state.json"), JSON.stringify({ tickets, days: {} }));
}

function watcher(world, extra = {}) {
  const woken = [];
  const config = { home: world.home, seenFile: join(world.home, "alerts.seen.json"), extraRepos: [], blockGraceMs: 600_000, ghBin: FAKE_GH, maxAttempts: 3, log: () => {}, wake: (_, events) => woken.push(...events), ...extra };
  return async (at) => {
    await runOnce({ ...config, now: () => minutes(at) });
    return woken.splice(0);
  };
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

for (const [kind, seen, extra] of [
  ["a new watcher", undefined, {}],
  ["a watcher that ran before there were helpers, and whose posts fail", { initialized: true, ghCheckedAt: minutes(-1).toISOString() }, { discordUrl: "http://127.0.0.1:1/hook" }],
]) {
  test(`${kind} wakes nobody on its first pass, then once for each event, with the merges of one pass together`, async () => {
    const world = helperWorld();
    const ready = Object.fromEntries(["N-1", "N-2"].map((id) => [`tickets/ready/${id}.md`, `# Ticket ${id}\n`]));
    const notes = publishedApp(world, "notes", "main", { files: ready, state: { "N-2": { status: "blocked", reason: "old trouble" } } });
    const shop = publishedApp(world, "shop", "trunk");
    const live = git(shop.repo, "rev-parse", "HEAD");
    put(join(shop.dir, "live.json"), JSON.stringify({ name: "Shop", commit: ["echo", live], url: "https://shop.example" }));
    const gh = join(world.root, "gh");
    process.env.FAKE_GH = gh;
    put(join(gh, "releases.json"), JSON.stringify([{ tagName: "v1.0.0", targetCommitish: live }]));
    const old = [pull(1, "N-0", "main", "Old one", -500), pull(2, "S-0", "trunk", "Old two", -400)];
    put(join(gh, "prs.json"), JSON.stringify(old));
    if (seen) put(join(world.home, "alerts.seen.json"), JSON.stringify(seen));
    const pass = watcher(world, extra);

    assert.deepEqual([await pass(0), await pass(11), await pass(22)], [[], [], []]);

    put(join(notes.repo, "tickets/ready/N-3.md"), "# Brand new\n");
    setState(notes, { "N-1": { status: "blocked", reason: "gates red" }, "N-2": { status: "blocked", reason: "old trouble" } });
    put(join(gh, "prs.json"), JSON.stringify([...old, pull(3, "N-4", "main", "Bigger buttons", 23), pull(4, "S-1", "trunk", "Faster basket", 24)]));
    assert.deepEqual(await pass(30), [
      { woke: "merged", tickets: [{ project: "notes", id: "N-4", title: "Bigger buttons" }, { project: "shop", id: "S-1", title: "Faster basket" }] },
      { woke: "filed", app: "notes", id: "N-3" },
    ]);
    assert.deepEqual(await pass(41), [{ woke: "blocked", app: "notes", id: "N-1" }]);
    assert.deepEqual([await pass(42), await pass(60)], [[], []]);

    setState(notes, { "N-2": { status: "resume" }, "N-1": { status: "blocked", reason: "check red" } });
    await pass(61);
    assert.deepEqual(await pass(72), [{ woke: "blocked", app: "notes", id: "N-1" }], "blocked again for another reason is another event");
  });
}

test("a project added later wakes nobody for the tickets it brings, only for those filed afterwards", async () => {
  const world = helperWorld();
  addApp(world, "notes");
  const pass = watcher(world);
  await pass(0);
  const old = Object.fromEntries(["O-1", "O-2", "O-3"].map((id) => [`tickets/ready/${id}.md`, `# Ticket ${id}\n`]));
  const later = addApp(world, "later", { files: old });
  const empty = addApp(world, "empty");
  assert.deepEqual([await pass(1), await pass(2)], [[], []]);
  put(join(later.repo, "tickets/ready/O-4.md"), "# New\n");
  put(join(empty.repo, "tickets/ready/E-1.md"), "# First\n");
  assert.deepEqual(await pass(3), [{ woke: "filed", app: "empty", id: "E-1" }, { woke: "filed", app: "later", id: "O-4" }]);
});

test("an event wakes the helpers that speak on it,one that fails does not stop the others, and a ticket that is gone wakes nobody", async () => {
  const world = helperWorld();
  addApp(world, "notes", { files: { "tickets/ready/N-1.md": "# Stuck thing\n\nUnder test.\n" }, state: { "N-1": { status: "blocked", reason: "the button is missing" } } });
  world.setPlan({ fail: "create" });
  const slow = wake(world.config, [
    { woke: "merged", tickets: [{ project: "notes", id: "N-4", title: "Bigger buttons" }, { project: "shop", id: "S-1", title: "Faster basket" }] },
    { woke: "blocked", app: "notes", id: "N-1" },
    { woke: "filed", app: "notes", id: "N-9" },
  ]);
  await until(() => world.calls("create").length === 1);
  world.setPlan({});
  await slow;
  const latest = (slug) => answersOf(world.config, { slug }).map((row) => [row.woke, row.headline]);
  assert.match(latest("reporter")[0].join(" "), /merged It could not be started/);
  assert.deepEqual(latest("troubleshooter"), [["blocked", "All is well"]]);
  assert.deepEqual(latest("owners-eye"), []);
  const [merged, blocked] = world.sent();
  assert.match(merged, /"Bigger buttons" \(N-4 in notes\), "Faster basket" \(S-1 in shop\)/);
  assert.match(blocked, /Why is N-1 in notes stuck[\s\S]*Under test\.[\s\S]*the button is missing/);
  assert.match(readFileSync(join(world.home, "helpers/helpers.log"), "utf8"), /owners-eye not woken: N-9 in notes is gone/);
});

test("alerts go out while a helper hangs, and helpers post nothing themselves", async () => {
  const world = helperWorld({ plan: { hang: "apply" } });
  const app = addApp(world, "notes", { files: { "tickets/ready/N-1.md": "# One\n", "tickets/ready/N-2.md": "# Two\n" } });
  const posts = [];
  const hub = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      posts.push(JSON.parse(body).embeds[0].title);
      res.writeHead(204).end();
    });
  });
  await new Promise((resolve) => hub.listen(0, "127.0.0.1", resolve));
  process.env.ACHENTIC_ANT_BIN = world.config.antBin;
  const pass = watcher(world, { wake: undefined, discordUrl: `http://127.0.0.1:${hub.address().port}/hook` });
  try {
    await pass(0);
    setState(app, { "N-1": { status: "blocked", reason: "red" } });
    await pass(1);
    const began = Date.now();
    await pass(12);
    assert.ok(Date.now() - began < 5000, "the pass does not wait for the helper");
    assert.deepEqual(posts, ["Blocked: One"]);
    const [hanging] = await until(() => world.calls("apply").length > 0 && world.calls("apply"));
    const helper = Number(readFileSync(join(world.home, "helpers/lock/pid"), "utf8"));

    setState(app, { "N-1": { status: "blocked", reason: "red" }, "N-2": { status: "blocked", reason: "red too" } });
    await pass(13);
    await pass(24);
    assert.deepEqual(posts, ["Blocked: One", "Blocked: Two"]);
    assert.deepEqual([hanging.pid, helper].map(alive), [true, true], "the helper was hanging all along");

    world.setPlan({});
    process.kill(hanging.pid, "SIGKILL");
    const answers = await until(() => {
      const rows = answersOf(world.config, { slug: "troubleshooter" });
      return rows.length === 2 && rows;
    });
    assert.deepEqual(answers.map((row) => row.failed === undefined), [false, true]);
    await until(() => !alive(helper) && !existsSync(join(world.home, "helpers/lock")));
    assert.equal(posts.length, 2);
  } finally {
    delete process.env.ACHENTIC_ANT_BIN;
    world.setPlan({});
    for (const call of world.calls("apply").filter((item) => alive(item.pid))) process.kill(call.pid, "SIGKILL");
    hub.close();
  }
});
