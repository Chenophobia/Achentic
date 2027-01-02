import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { test } from "node:test";
import { checkerFirst } from "../src/prompts.mjs";
import { endLeftovers, shimTarget } from "../src/run.mjs";
import { until, workshop } from "./support.mjs";

const isRunning = (pid) => {
  try {
    process.kill(pid, 0);
    return !/^State:\s+Z/m.test(existsSync(`/proc/${pid}/status`) ? readFileSync(`/proc/${pid}/status`, "utf8") : "");
  } catch {
    return false;
  }
};

test("a stop and a start lose nothing and leave no agent running", async (t) => {
  const shop = workshop(t);
  const first = shop.open();
  const lock = () => writeFileSync(join(shop.home, "work", "app", "clone", "worktrees", "AP-1", "index.lock"), "");
  shop.plan("AP-1", { builder: [{ write: { "half.txt": "half\n" }, child: true, waitFor: "never" }, { write: { "half.txt": "whole\n" } }] });
  first.add({ project: "app", text: "Write it" });
  const before = shop.worker(first);
  await before.start();
  const waits = join(shop.agents, "AP-1.waits");
  await until(() => existsSync(waits), "the builder works");
  const pids = [readFileSync(waits, "utf8"), readFileSync(join(shop.agents, "AP-1.child"), "utf8")].map(Number);
  assert.deepEqual(pids.map(isRunning), [true, true]);
  lock();
  await before.stop();
  assert.deepEqual(pids.map(isRunning), [false, false]);
  assert.equal(shop.git("show", "agent/AP-1:half.txt"), "half\n");
  const second = shop.open();
  await shop.worker(second).start();
  await shop.reaches(second, "AP-1", "merged");
  assert.equal(shop.main("half.txt"), "whole\n");
  const [one, two] = shop.calls();
  assert.deepEqual([two.resumed, two.session], [true, one.session]);
});

test("a paused first build gets the added words when it resumes", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  shop.plan("AP-1", { builder: [{ write: { "work.txt": "half\n" }, waitFor: "never" }, { write: { "work.txt": "whole\n" } }] });
  hub.add({ project: "app", text: "Write it" });
  const worker = shop.worker(hub);
  await worker.start();
  await until(() => existsSync(join(shop.agents, "AP-1.waits")), "the first build is running");
  hub.change("AP-1", "pause");
  await until(() => hub.request("AP-1").status === "queued" && worker.jobs.size === 0, "the first build is paused");
  assert.equal(hub.request("AP-1").head, undefined);
  hub.change("AP-1", "note", { note: "Mention the opening hours" });
  hub.change("AP-1", "resume");
  await shop.reaches(hub, "AP-1", "merged");
  const [, resumed] = shop.calls();
  assert.equal(resumed.resumed, true);
  assert.match(resumed.prompt, /Mention the opening hours/);
});

test("the checker gets the owner's added words on its next look", async (t) => {
  const review = { checkSession: "first-check", checkedAt: "first-commit" };
  for (const [action, note] of [["note", "Close at six"], ["again", "Close at seven"], ["again", ""]]) {
    await t.test(note ? `${action} with words` : "again without words", async (t) => {
      const hub = workshop(t).open();
      const machine = "mac-mini";
      const claim = () => hub.claim(machine, { ai: "claude" }).request;
      const text = "Close at five";
      const { id } = hub.add({ project: "app", text });
      const first = claim();
      const patch = { ...review, session: "builder", sessionAt: machine, feedback: "The old closing time was wrong" };
      await hub.report(machine, { request: id, claim: first.claim, kind: action === "again" ? "stuck" : "noted", reason: patch.feedback, patch });
      hub.change(id, action, { note });
      const next = claim();
      assert.equal(next.session, patch.session);
      assert.equal(next.checkSession, note ? undefined : review.checkSession);
      assert.equal(next.checkedAt, note ? undefined : review.checkedAt);
      if (note) {
        assert.ok(next.feedback.includes(note));
        if (action === "again") assert.ok(next.feedback.startsWith(`The owner says: ${note}`));
        const prompt = checkerFirst(next, { port: 4730, base: "origin/main" });
        assert.match(prompt, /If the owner's instructions conflict, follow the most recent ones\./);
        assert.ok(prompt.includes(`${text}\n\nAdded later: ${note}`));
      } else assert.equal(next.text, text);
    });
  }
});

test("agents that outlive a crash are ended at the next start", async (t) => {
  const { root } = workshop(t);
  const agent = "require('fs').writeFileSync('pid', String(process.pid)); setInterval(() => {}, 1000)";
  const program = `import { run } from ${JSON.stringify(new URL("../src/run.mjs", import.meta.url).href)};\nawait run(process.execPath, ["-e", ${JSON.stringify(agent)}], { cwd: ${JSON.stringify(root)}, watch: ${JSON.stringify(join(root, "running", "one.json"))} });`;
  const hub = spawn(process.execPath, ["--input-type=module", "-e", program], { stdio: "ignore" });
  const file = join(root, "pid");
  const pid = await until(() => existsSync(file) && Number(readFileSync(file, "utf8")), "the agent runs");
  await until(() => JSON.parse(readFileSync(join(root, "running", "one.json"), "utf8")).known.length > 0, "it is written down");
  hub.kill("SIGKILL");
  if (process.platform !== "win32") assert.equal(isRunning(pid), true);
  await endLeftovers(join(root, "running"));
  await until(() => !isRunning(pid), "the agent ends");
});

test("a used-up plan pauses the work and it goes on later", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  shop.plan("AP-1", { builder: [{ write: { "a.txt": "half\n" }, fail: "You've hit your session limit · resets 3am" }, { write: { "a.txt": "whole\n" } }] });
  hub.add({ project: "app", text: "Write it" });
  await shop.worker(hub).start();
  await until(() => hub.computers()[0]?.hold, "the computer waits");
  const one = hub.request("AP-1");
  assert.deepEqual([one.status, one.tries, shop.calls().length], ["queued", 0, 1]);
  hub.computers();
  hub.store.machines.value["mac-mini"].hold.until = 0;
  const done = await shop.reaches(hub, "AP-1", "merged");
  assert.equal(done.tries, 0);
  assert.equal(shop.main("a.txt"), "whole\n");
});

test("a full disk starts nothing new and keeps what was done", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  let disk = 100;
  shop.plan("AP-1", { builder: [{ write: { "a.txt": "a\n" }, waitFor: "go" }] });
  shop.plan("AP-2", { builder: [{ write: { "b.txt": "b\n" } }] });
  hub.add({ project: "app", text: "One" });
  await shop.worker(hub, { computer: () => ({ disk, memory: 100 }) }).start();
  await until(() => existsSync(join(shop.agents, "AP-1.waits")), "the first one works");
  disk = 2;
  hub.add({ project: "app", text: "Two" });
  await until(() => hub.computers()[0].disk === 2, "the worker saw it");
  writeFileSync(join(shop.agents, "go"), "");
  await shop.reaches(hub, "AP-1", "merged");
  assert.equal(hub.request("AP-2").status, "queued");
  disk = 100;
  await shop.reaches(hub, "AP-2", "merged");
});

test("two computers never work on the same request, and a request can move on", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  shop.plan("AP-1", { builder: [{ write: { "a.txt": "a\n" }, waitFor: "never" }, { write: { "a.txt": "finished\n" } }] });
  shop.plan("AP-2", { builder: [{ write: { "b.txt": "b\n" }, waitFor: "never" }] });
  for (const text of ["One", "Two"]) hub.add({ project: "app", text });
  const options = { slots: 1 };
  const mini = shop.worker(hub, options);
  const pc = shop.worker(hub, { ...options, name: "pc", folder: join(shop.root, "pc") });
  await Promise.all([mini.start(), pc.start()]);
  await until(() => shop.calls().length === 2, "both start");
  assert.deepEqual(shop.calls().map((one) => one.id).sort(), ["AP-1", "AP-2"]);
  const [holder, other] = hub.request("AP-1").machine === "pc" ? [pc, mini] : [mini, pc];
  await other.stop();
  hub.change("AP-2", "drop");
  hub.change("AP-1", "over");
  hub.store.machines.value[hub.request("AP-1").machine ?? "nobody"] = {};
  const fresh = shop.worker(hub, { ...options, name: "laptop", folder: join(shop.root, "laptop") });
  await until(() => holder.jobs.size === 0 || hub.request("AP-1").status === "merged", "the old computer lets go");
  await fresh.start();
  await shop.reaches(hub, "AP-1", "merged");
  assert.equal(shop.main("a.txt"), "finished\n");
});

test("three failed tries stop a request and tell the owner", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  const login = (text) => ({ write: { "src/login.js": `export const name = "${text}";\n` } });
  shop.plan("AP-1", { builder: ["a", "b", "c", "d"].map(login), checker: [{ verdict: "FAIL", problem: "nobody gets in" }] });
  hub.add({ project: "app", text: "Change the sign-in" });
  await shop.worker(hub).start();
  const one = await shop.reaches(hub, "AP-1", "stopped");
  assert.match(one.stopReason, /nobody gets in/);
  assert.equal(shop.calls().filter((call) => call.role === "checker").length, 3);
  assert.equal(shop.github.pulls[0].merged, false);
  assert.deepEqual(shop.sent.map(({ title }) => title), ["Stuck: A change"]);
});

test("a computer that cannot finish a request finds out before an agent starts", async (t) => {
  const shop = workshop(t, { files: { "package.json": '{"devDependencies":{"@biomejs/biome":"2"}}' } });
  const hub = shop.open();
  hub.add({ project: "app", text: "Write it" });
  await shop.worker(hub).start();
  await until(() => hub.computers()[0]?.hold, "the computer steps back");
  const one = hub.request("AP-1");
  assert.deepEqual([one.status, one.machine, one.tries, shop.calls().length, shop.sent.length], ["queued", undefined, 0, 0, 1]);
});

test("every kind of start file that npm writes on Windows is understood", () => {
  const from = (path) => `SET "_prog=%dp0%\\node.exe"\r\n"%_prog%"  "%dp0%\\${path}" %*`;
  assert.match(shimTarget("bin/biome.cmd", from("..\\@biomejs\\biome\\bin\\biome")), /@biomejs.biome.bin.biome$/);
  assert.match(shimTarget("bin/codex.cmd", from("node_modules\\codex\\codex.js")), /codex\.js$/);
  assert.equal(shimTarget("bin/tool.cmd", '"%dp0%\\tool.exe" %*'), undefined);
});
