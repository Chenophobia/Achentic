import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import { versionDetails } from "../page/releases.mjs";
import { createAlerts } from "../src/alerts.mjs";
import { createGithub } from "../src/github.mjs";
import { readJson, writeJson } from "../src/files.mjs";
import { HubUnavailable, localLine } from "../src/line.mjs";
import { SELF, SELF_PROJECT, createReleases, notesOf } from "../src/release.mjs";
import { builderSaid, checkerSaid, releaseRemovals } from "../src/prompts.mjs";
import { runningPage, supervise, switchFile, treeFor } from "../src/supervise.mjs";
import { until, workshop } from "./support.mjs";

test("past versions keep ticket wording and removals, without pull request titles or numbers", () => {
  const builder = builderSaid("KIND: improved\nTLDR: Maps open sooner.\nREMOVED: The map switch is gone.\nDONE: Open a map.");
  assert.equal(builder.tldr, "Maps open sooner.");
  assert.equal(builder.removed, "The map switch is gone.");
  const checker = checkerSaid("TLDR: Routes appear faster.\nREMOVED: The old map switch is gone.\nVERDICT: PASS");
  assert.equal(checker.verdict, "PASS");
  assert.deepEqual(releaseRemovals("REMOVED: MT-1 | The old map switch is gone.\nVERDICT: PASS"), { "MT-1": checker.removed });
  const versionTickets = [
    { id: "MT-1", kind: builder.kind, title: "Faster routes", builtTldr: checker.tldr, removed: checker.removed, pull: 35 },
    { id: "MT-2", kind: builderSaid("KIND: removed\nDONE: The quiz is gone.").kind, title: "Weekly quiz", tldr: "The weekly quiz is gone.", pull: 36 },
  ];
  const notes = notesOf(versionTickets, ["Private pull request title (#37)"]);
  assert.match(notes, /## Removed\n\n- Weekly quiz \(#36\) — The weekly quiz is gone\.\n- Faster routes \(#35\) — The old map switch is gone\./);
  const version = { notes, requests: ["MT-1", "MT-2"] };
  assert.deepEqual(versionDetails(version, versionTickets).entries, [
    ["improved", [{ title: "Faster routes", summary: "Routes appear faster." }]],
    ["removed", [{ title: "Faster routes", summary: "The old map switch is gone." }, { title: "Weekly quiz", summary: "The weekly quiz is gone." }]],
  ]);
  assert.deepEqual(versionDetails({ notes }, []).entries, [
    ["improved", [{ title: "Faster routes", summary: "Routes appear faster." }]],
    ["removed", [{ title: "Weekly quiz", summary: "The weekly quiz is gone." }, { title: "Faster routes", summary: "The old map switch is gone." }]],
  ]);
  assert.deepEqual(versionDetails({ notes: [
    "- [Save your route](https://trails.example/guide) (MT-3, #38)",
    "- [Private pull request title](https://github.com/acme/trails/pull/39)",
    "- Update dependencies (#40)",
    "- Bump lodash from 4.17.20 to 4.17.21",
    "- [All changes](https://github.com/acme/trails/compare/v1...v2)",
    "**Full Changelog**: https://github.com/acme/trails/compare/v1...v2",
  ].join("\n") }, []).entries, [["", [{ title: "Save your route", summary: undefined }]]]);
  assert.equal(versionDetails({ notes: "## Also in it\n- Private pull request title (#41)" }, []).empty, "Small changes inside. Nothing you would notice.");
  assert.deepEqual(versionDetails({ notes: "These notes cover everything since 1.1.0.\n\n## New\n\n- Save a trail" }, []).entries,
    [["new", [{ title: "Save a trail", summary: undefined }]]]);
  assert.equal(versionDetails({}, []).empty, "No description from that time.");
});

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
  assert.deepEqual(shop.releases.next.get("app"), { new: "1.0.0", fix: "1.0.0", big: "1.0.0" });
  await assert.rejects(shop.releases.release("app", { expected: "2.0.0" }), /The next version changed/);
  assert.equal(shop.live(), shop.first);
  const { version, notes, from } = await shop.releases.release("app", { expected: shop.releases.next.get("app").new, from: "Mission control" });
  assert.equal(from, "Mission control");
  assert.equal(version, "1.0.0");
  assert.match(notes, /Made one[\s\S]*Put in by hand/);
  assert.deepEqual(shop.releases.also.get("app"), []);
  assert.equal(shop.live(), shop.git("rev-parse", "main").trim());
  const looked = shop.calls().filter((one) => one.role === "checker");
  assert.equal(looked.length, 1);
  assert.match(looked[0].prompt, /Made one[\s\S]*Made three/);
  const before = { ...shop.hub.request("AP-1") };
  const corrected = shop.hub.change("AP-1", "tldr", { title: "A clearer welcome", note: "You get a clearer welcome." });
  await shop.releases.correctNotes(before, corrected);
  const updated = shop.releases.recordOf("app").list[0].notes;
  assert.match(updated, /A clearer welcome.*You get a clearer welcome\.[\s\S]*Put in by hand/);
  assert.equal(shop.github.releases[0].body, updated);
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
  assert.equal(shop.releases.recordOf("app").list.at(-1).previousRestarted, true);
  assert.equal(shop.live(), good);
  const { version } = await shop.releases.release("app", { level: "fix" });
  assert.equal(version, "1.1.1");
  assert.notEqual(shop.live(), good);
  await shop.releases.back("app", { from: "Hub" });
  assert.equal(shop.releases.recordOf("app").list.at(-1).backFrom, "Hub");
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

test("Achentic looks at master and counts only changes since the installed version", async (t) => {
  const shop = workshop(t, { files: { "achentic.mjs": 'process.on("message", () => {}); process.send({ ready: true });' } });
  const installed = shop.git("rev-parse", "main").trim();
  shop.git("branch", "-m", "main", "master");
  const hub = shop.open({ ownProject: { ...SELF_PROJECT, url: shop.origin, live: { url: "http://localhost" } } });
  const merged = (title, commit) => hub.store.save(Object.assign(hub.add({ project: SELF, text: title }), { status: "merged", commit }));
  const old = merged("Already installed", installed);
  let switched;
  const worker = shop.worker(hub);
  const releases = createReleases({ home: shop.home, hub, drain: (change) => worker.drain(change), self: { switching: () => false, change: (change) => { switched = change; } } });
  releases.recover({ current: { commit: installed, version: "installed" } });
  await releases.look(hub.project(SELF));
  assert.equal(old.version, "installed");
  assert.deepEqual(releases.waiting(SELF).fresh, []);
  await assert.rejects(releases.release(SELF), /Everything that is merged is live already/);

  const next = shop.git("commit-tree", "master^{tree}", "-p", "master", "-m", "New change").trim();
  shop.git("update-ref", "refs/heads/master", next);
  const fresh = merged("New change", next);
  shop.git("tag", "v1.1.0", installed);
  releases.recover({ current: { commit: installed, version: "installed" }, result: { record: { version: "2.2.3" }, why: "The trial failed" } });
  await releases.look(hub.project(SELF));
  assert.deepEqual(releases.waiting(SELF).fresh.map((one) => one.id), [fresh.id]);
  assert.deepEqual(releases.also.get(SELF), []);
  const preview = releases.next.get(SELF);
  assert.deepEqual(preview, { big: "3.0.0", new: "2.3.0", fix: "2.2.4" });
  await assert.rejects(releases.release(SELF, { expected: "1.2.0" }), /The next version changed/);
  await assert.rejects(releases.release(SELF, { level: "big", expected: "2.0.0" }), /The next version changed/);
  assert.equal(switched, undefined);
  shop.git("branch", "main", installed);
  hub.add({ project: "app", text: "Build before switching" });
  shop.plan("AP-1", { builder: [{ write: { "words.txt": "new words\n" }, saveFiles: ["words.txt"], stage: ["words.txt"], commit: false, waitFor: "go" }] });
  await worker.start();
  await until(() => existsSync(join(shop.agents, "AP-1.waits")), "the hub builder starts");
  const releasing = releases.release(SELF, { level: "big", expected: preview.big });
  const waiting = await until(() => hub.waitingForStep?.() || switched, "the release reaches the switch");
  assert.equal(waiting, "AP-1");
  assert.equal(switched, undefined);
  hub.add({ project: "app", text: "Wait until after the switch" });
  writeFileSync(join(shop.agents, "go"), "");
  const released = await releasing;
  await worker.stop();
  assert.equal(hub.request("AP-1").status, "queued");
  assert.equal(hub.request("AP-2").status, "queued");
  assert.deepEqual(shop.calls().map(({ id, role }) => [id, role]), [["AP-1", "builder"]]);
  assert.equal(released.version, preview.big);
  assert.deepEqual(switched.target, { version: preview.big, commit: next });
  await shop.worker(hub).start();
  await shop.reaches(hub, "AP-1", "merged");
  assert.equal(shop.calls().filter(({ id }) => id === "AP-1").length, 1);
});

test("a helper saves the checker's decision before switching, even when the hub restarts", async (t) => {
  const shop = workshop(t, { project: { careful: ["words.txt"] } });
  let hub = shop.open();
  let line = localLine(hub, "helper");
  const target = { commit: "a".repeat(40), version: "2.0.0" };
  let offered = false;
  let offline = false;
  let missed = false;
  let lostReply = false;
  let switched;
  const worker = shop.worker(hub, {
    hub: {
      ...line,
      claim: async (input) => offered ? { update: target } : line.claim(input),
      async ping(input) {
        if (offline) throw new HubUnavailable("The hub is restarting");
        return line.ping(input);
      },
      async report(input) {
        if (input.kind === "failed" && offline) {
          missed = true;
          throw new HubUnavailable("The hub is restarting");
        }
        const answer = await line.report(input);
        if (input.kind === "failed" && !lostReply) {
          lostReply = true;
          hub = shop.open();
          line = localLine(hub, "helper");
          throw new HubUnavailable("The reply was lost");
        }
        return answer;
      },
    },
    update: (next) => worker.drain(() => { switched = next; }),
  });
  hub.add({ project: "app", text: "Check before switching" });
  shop.plan("AP-1", {
    builder: [{ write: { "words.txt": "first\n" } }, { write: { "words.txt": "repaired\n" } }],
    checker: [{ waitFor: "go", verdict: "FAIL", problem: "Needs a repair" }, { verdict: "PASS" }],
  });
  await worker.start();
  await until(() => existsSync(join(shop.agents, "AP-1.waits")), "the helper checker starts");
  offered = true;
  await until(() => hub.waitingForStep?.() === "AP-1", "the helper waits to switch");
  assert.equal(switched, undefined);
  offline = true;
  writeFileSync(join(shop.agents, "go"), "");
  await until(() => missed, "the checker finishes while the hub is down");
  hub = shop.open();
  line = localLine(hub, "helper");
  offline = false;
  await until(() => switched || shop.calls().length > 2, "the helper is ready to switch");
  assert.deepEqual(switched, target);
  await worker.stop();
  assert.match(hub.request("AP-1").feedback, /Needs a repair/);
  assert.equal(hub.request("AP-1").tries, 1);
  assert.equal(hub.request("AP-1").steps.filter(({ who }) => who === "Checker").length, 1);
  assert.deepEqual(shop.calls().map(({ role }) => role), ["builder", "checker"]);
  await shop.worker(hub, { name: "helper" }).start();
  await shop.reaches(hub, "AP-1", "merged");
  assert.deepEqual(shop.calls().map(({ role }) => role), ["builder", "checker", "builder", "checker"]);
});

test("the supervisor brings mission control back when the new hub cannot start", async (t) => {
  const { root, home, ends } = workshop(t);
  const current = { commit: "a".repeat(40), version: "1.0.0" };
  const program = join(root, "achentic.mjs");
  const trigger = join(root, "release");
  const page = join(root, "page");
  const file = switchFile(home);
  writeJson(file, { current });
  writeFileSync(program, `
    import { createServer } from "node:http";
    import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
    const installed = JSON.parse(process.env.ACHENTIC_RUNNING);
    const page = ${JSON.stringify(page)};
    const trigger = ${JSON.stringify(trigger)};
    const server = createServer((_, res) => res.end(JSON.stringify({ achentic: installed })));
    server.listen(Number(process.env.PORT) || 0, "127.0.0.1", () => {
      const { port } = server.address();
      writeFileSync(page, String(port));
      process.send({ ready: true, port });
    });
    process.on("message", ({ stop }) => { if (stop) process.exit(0); });
    setInterval(() => {
      if (!existsSync(trigger)) return;
      const target = JSON.parse(readFileSync(trigger, "utf8"));
      unlinkSync(trigger);
      process.send({ change: { target } });
    }, 20);
  `);
  const control = new AbortController();
  const staysUp = supervise({ home, program, what: "hub", within: 2_000, again: 20, signal: control.signal });
  ends.push(async () => { control.abort(); await staysUp; });
  const port = await until(() => Number(existsSync(page) && readFileSync(page)), "the hub opens", 5_000);
  assert.equal(await runningPage(port, current.commit), true);
  for (const [letter, program, reason] of [
    ["b", "This version has a syntax error.\n", /SyntaxError/],
    ["c", 'process.on("SIGTERM", () => {}); setInterval(() => {}, 50);\n', /did not answer/],
  ]) {
    const target = { commit: letter.repeat(40), version: "1.1.0" };
    const tree = treeFor(home, target.commit);
    mkdirSync(tree, { recursive: true });
    writeFileSync(join(tree, "achentic.mjs"), program);
    writeJson(trigger, target);
    const result = await until(() => {
      const result = readJson(file).result;
      return result?.target.commit === target.commit && result;
    }, "the attempted switch finishes", 5_000);
    await until(() => runningPage(Number(readFileSync(page)), current.commit), "the previous hub answers again", 5_000);
    assert.match(result.why, reason);
    assert.deepEqual(readJson(file).current, current);
  }
});
