import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { workClock } from "../page/tickets.mjs";
import { askAgent } from "../src/agents.mjs";
import { git, gitRemote } from "../src/git.mjs";
import { computerOf } from "../src/main.mjs";
import { createHub, proofOf } from "../src/hub.mjs";
import { remoteLine } from "../src/line.mjs";
import { builderSaid, checkerFirst, checkerSaid } from "../src/prompts.mjs";
import { endLeftovers, family, run, shimTarget } from "../src/run.mjs";
import { createPage } from "../src/server.mjs";
import { until, workshop } from "./support.mjs";

test("Codex resumes the checker read-only to give its verdict", async () => {
  const session = "12345678-1234-1234-1234-123456789abc";
  const fake = `
    const args = process.argv.slice(1);
    if (args.includes("--sandbox")) throw new Error("resume rejects --sandbox");
    const at = args.indexOf('sandbox_mode="read-only"');
    if (args[0] !== "exec" || args[1] !== "resume" || at < 0 || args[at - 1] !== "-c" || args.at(-2) !== ${JSON.stringify(session)}) {
      throw new Error("expected a read-only resume of the checker session");
    }
    console.log(JSON.stringify({ type: "item.completed", item: { type: "agent_message", text: "VERDICT: PASS" } }));
    console.log(JSON.stringify({ type: "turn.completed", usage: {} }));
  `;
  const answer = await askAgent({ kind: "codex", command: [process.execPath, "-e", fake, "--"] }, {
    tree: process.cwd(), session, look: true, reading: true, prompt: "Give your verdict now.",
  });
  assert.equal(answer.ok, true, answer.error);
  assert.equal(answer.session, session);
  assert.equal(checkerSaid(answer.text).verdict, "PASS");
});

test("resuming a Codex session counts each turn only once", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "achentic-codex-usage-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const builder = "11111111-1111-4111-8111-111111111111";
  const checker = "22222222-2222-4222-8222-222222222222";
  let hub = createHub({ home });
  hub.store.projects.value.app = { key: "A", ais: ["codex"] };
  hub.store.projects.save();
  const { id } = hub.add({ project: "app", text: "A change that needs a repair" });
  const { request } = hub.claim("pc", { ai: "codex" });
  const note = (session, tokens, resumed) => hub.report("pc", {
    request: id, claim: request.claim, kind: "noted",
    step: { who: session === builder ? "Builder" : "Checker", ai: "codex", tokens, usageSession: session, resumed },
  });
  await note(builder, 114, false);
  await note(checker, 52, false);
  hub = createHub({ home });
  await note(builder, 310, true);
  await note(checker, 17, true);
  await note(checker, 36, true);
  const turns = hub.request(id).steps.slice(1).map((step) => step.tokens);
  assert.deepEqual(turns, [114, 52, 196, 17, 19]);
  assert.equal(turns.reduce((sum, count) => sum + count), 398);
});

test("checker findings keep the whole list in the middle or at the end", () => {
  const findings = "- First finding\n- Second finding\n\nBoth need a fix.";
  const checked = "Tried the first case.\nTried the second case.";
  const remarks = "One small thing.\n\nAnother small thing.";
  for (const text of [
    `CHECKED: ${checked}\nREMARKS: ${remarks}\nVERDICT: FAIL\nPROBLEM:\n${findings}`,
    `CHECKED: ${checked}\nPROBLEM:\n${findings}\n**REMARKS:**\n${remarks}\nVERDICT: FAIL`,
  ]) {
    assert.deepEqual(checkerSaid(text), { verdict: "FAIL", checked, remarks, problem: findings });
  }
});

test("the builder summary keeps multiline DONE and NOT CHECKED", () => {
  const done = "Made two changes.\r\n- First change\r\n- Second change\r\n\r\nBoth work together.";
  const open = "- Tablet\r\n- Phone";
  const text = `TITLE: Two changes\r\nMore about the title\r\nKIND: improved\r\nDONE: ${done}\r\nNOT CHECKED:\r\n${open}`;
  assert.deepEqual(builderSaid(text), { title: "Two changes", kind: "improved", summary: `${done}\n\nNot checked: ${open}` });
});

test("empty and missing form fields use the reply as a fallback", () => {
  for (const text of ["VERDICT: FAIL", "PROBLEM:\n\nVERDICT: FAIL", "VERDICT: FAIL\nPROBLEM:  "]) {
    assert.equal(checkerSaid(text).problem, text.trim());
  }
  for (const text of ["TITLE: A change", "DONE:  \n\nTITLE: A change", "TITLE: A change\nDONE:"]) {
    assert.equal(builderSaid(text).summary, text.trim());
  }
});

const isRunning = (pid) => {
  try {
    process.kill(pid, 0);
    return !/^State:\s+Z/m.test(existsSync(`/proc/${pid}/status`) ? readFileSync(`/proc/${pid}/status`, "utf8") : "");
  } catch {
    return false;
  }
};

test("Git retries a broken connection but does not retry a refused push", async (t) => {
  const shop = workshop(t);
  const requests = new Map();
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const path = url.pathname;
    const count = (requests.get(path) ?? 0) + 1;
    requests.set(path, count);
    if (path.startsWith("/refused/")) return res.writeHead(403).end();
    if (count === 1) return req.socket.resetAndDestroy();
    if (count === 2) return path.startsWith("/push/") ? req.socket.destroy() : res.writeHead(502).end();
    const service = url.searchParams.get("service");
    const announcement = `# service=${service}\n`;
    const size = (Buffer.byteLength(announcement) + 4).toString(16).padStart(4, "0");
    res.writeHead(200, { "content-type": `application/x-${service}-advertisement` }).end(`${size}${announcement}00000000`);
  });
  t.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  await new Promise((resolve, reject) => server.once("error", reject).listen(Number(process.env.PORT) || 0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  await gitRemote(shop.origin, ["push", "--dry-run", `${url}/push`, "main"]);
  await gitRemote(shop.origin, ["fetch", `${url}/fetch`, "refs/heads/*:refs/remotes/test/*"]);
  await assert.rejects(gitRemote(shop.origin, ["push", "--dry-run", `${url}/refused`, "main"]), /403/);
  assert.deepEqual(Object.fromEntries(requests), {
    "/push/info/refs": 3,
    "/fetch/info/refs": 3,
    "/refused/info/refs": 1,
  });
});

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

test("the work clock counts each attempt and skips time back in the queue", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const { id } = hub.add({ project: "app", text: "Write it" });
  const computer = "mac-mini";
  const claim = () => hub.claim(computer, { ai: "claude" }).request.claim;
  const report = (key, kind) => hub.report(computer, { request: id, claim: key, kind });
  now += 60_000;
  const first = claim();
  now += 12_000;
  await report(first, "paused");
  assert.equal(hub.request(id).workedMs, 12_000);
  now += 60_000;
  const second = claim();
  now += 4_000;
  await report(second, "ready");
  assert.deepEqual(workClock(hub.request(id)), { worked: 12_000, since: now - 4_000, step: now });
  now += 8_000;
  hub.change(id, "note", { note: "Try it again" });
  assert.deepEqual(workClock(hub.request(id)), { worked: 24_000, since: undefined, step: undefined });
});

test("a paused GitHub check freezes both clocks and keeps idle time out of the merged total", async (t) => {
  const shop = workshop(t);
  const github = {
    state: async () => ({ head: "head", mergeable: true }),
    tests: async () => ({ state: "green" }),
    merge: async () => "merged",
    dropBranch: async () => {},
  };
  const hub = shop.open({ github });
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const one = hub.add({ project: "app", text: "Write it" });
  const { claim } = hub.claim("mac-mini", { ai: "claude" }).request;
  Object.assign(one, { pull: 1, head: "head", lane: "fast" });
  now += 10_000;
  await hub.report("mac-mini", { request: one.id, claim, kind: "ready" });
  now += 5_000;
  hub.change(one.id, "pause");
  now += 60_000;
  hub.set({ project: "app", pausedProject: true });
  hub.change(one.id, "resume");
  const { since, step, pausedAt } = workClock(one);
  assert.equal(pausedAt - since, 15_000);
  assert.equal(pausedAt - step, 5_000);
  await hub.look();
  assert.equal(one.status, "github");
  now += 60_000;
  hub.set({ project: "app", pausedProject: false });
  now += 3_000;
  await hub.look();
  assert.equal(one.status, "merged");
  assert.equal(workClock(one).worked, 18_000);
});

async function interruptedClash(t, resolution) {
  const shop = workshop(t);
  const hub = shop.open();
  const tree = join(shop.home, "work", "app", "trees", "AP-1");
  shop.plan("AP-1", { builder: [
    { write: { "readme.txt": "ticket\n" }, waitFor: "base changed" },
    { write: { "readme.txt": resolution }, commit: false, waitFor: "never" },
    { commit: false },
  ] });
  hub.add({ project: "app", text: "Change the greeting" });
  const before = shop.worker(hub);
  await before.start();
  const waits = join(shop.agents, "AP-1.waits");
  const first = await until(() => existsSync(waits) && readFileSync(waits, "utf8"), "the first build waits");
  shop.commit("readme.txt", "main\n");
  writeFileSync(join(shop.agents, "base changed"), "");
  await until(() => readFileSync(waits, "utf8") !== first && readFileSync(join(tree, "readme.txt"), "utf8") === resolution, "the builder solves the clash");
  await before.stop();
  assert.equal(await git(tree, "diff", "--name-only", "--diff-filter=U"), "readme.txt");

  return { shop, tree };
}

async function finishInterruptedClash(shop) {
  const hub = shop.open();
  await shop.worker(hub).start();
  return shop.reaches(hub, "AP-1", "merged");
}

test("a solved clash is saved when an interrupted worker starts again", async (t) => {
  const { shop } = await interruptedClash(t, "joined\n");
  await finishInterruptedClash(shop);
  assert.equal(shop.main("readme.txt"), "joined\n");
});

test("an interrupted merge is committed even when its staged resolution changes no files", async (t) => {
  const { shop, tree } = await interruptedClash(t, "ticket\n");
  await git(tree, "add", "--", "readme.txt");
  assert.equal(await git(tree, "status", "--porcelain"), "");
  const otherParent = await git(tree, "rev-parse", "MERGE_HEAD");
  const before = await git(tree, "rev-parse", "HEAD^{tree}");

  const { head } = await finishInterruptedClash(shop);
  assert.equal(shop.git("rev-parse", `${head}^2`).trim(), otherParent);
  assert.equal(shop.git("rev-parse", `${head}^{tree}`).trim(), before);
  assert.equal(shop.main("readme.txt"), "ticket\n");
});

test("a restarted worker discards a merge with staged conflict markers", async (t) => {
  const { shop, tree } = await interruptedClash(t, "<<<<<<< HEAD\nticket\n=======\nmain\n>>>>>>> main\n");
  await git(tree, "add", "--", "readme.txt");
  assert.equal(await git(tree, "diff", "--name-only", "--diff-filter=U"), "");
  const before = await git(tree, "rev-parse", "HEAD");

  const hub = shop.open();
  await shop.worker(hub).start();
  const ticket = await shop.reaches(hub, "AP-1", "stopped", "merged");
  assert.equal(ticket.status, "stopped");
  assert.match(ticket.stopReason, /left a clash in readme\.txt/);
  assert.equal(await git(tree, "rev-parse", "HEAD"), before);
  assert.equal(await git(tree, "status", "--porcelain"), "");
  assert.equal(shop.main("readme.txt"), "main\n");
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

test("ending a ticket stops its detached program and leaves the other ticket running", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "achentic-processes-"));
  const running = join(root, "running");
  const stop = new AbortController();
  const otherFile = join(root, "other");
  const pidFile = join(root, "detached");
  let detachedPid;
  const longer = "setTimeout(() => {}, 30000)";
  const other = run(process.execPath, ["-e", `require("node:fs").writeFileSync(process.argv[1], String(process.pid)); ${longer}`, otherFile],
    { cwd: root, watch: join(running, "other.json"), signal: stop.signal });
  t.after(async () => {
    stop.abort();
    try {
      if (detachedPid) {
        try { process.kill(detachedPid, "SIGKILL"); } catch {}
      }
      await other;
    } finally {
      rmSync(root, { force: true, recursive: true, maxRetries: 10, retryDelay: 200 });
    }
  });
  const otherPid = await until(() => existsSync(otherFile) && Number(readFileSync(otherFile, "utf8")), "the other ticket runs", 5000);
  await endLeftovers(running);
  assert.equal(isRunning(otherPid), true);
  const program = `
    const child = require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(longer)}], {
      cwd: require("node:os").tmpdir(), detached: true, stdio: "ignore"
    });
    require("node:fs").writeFileSync(process.argv[1], String(child.pid));
    child.unref();
  `;
  const result = await run(process.execPath, ["-e", program, pidFile], { cwd: root, watch: join(running, "one.json") });
  assert.equal(result.code, 0, result.stderr);
  detachedPid = Number(readFileSync(pidFile, "utf8"));
  await until(() => !isRunning(detachedPid), "the detached program ends", 5000);
  detachedPid = undefined;
  assert.equal(isRunning(otherPid), true);
});

test("an agent is written down when its reported start is a second early", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "achentic-processes-"));
  t.after(() => rmSync(folder, { force: true, recursive: true }));
  const since = 20_000;
  const agent = { pid: process.pid + 1, parent: process.pid, started: since - 1000, birth: "100" };
  for (const missed of [false, true]) {
    const watch = process.platform !== "win32" ? join(folder, `${missed}.json`) : undefined;
    const people = family(watch, { since, root: agent.pid });
    if (missed) people.learn([]);
    assert.deepEqual(people.learn([agent]), [agent]);
    if (watch) {
      const saved = JSON.parse(readFileSync(watch, "utf8"));
      assert.deepEqual(saved.known.map(([pid]) => pid), [agent.pid]);
      if (process.platform === "linux") {
        const reopened = family(undefined, saved);
        const orphan = { ...agent, parent: 1, started: NaN };
        assert.deepEqual(reopened.learn([orphan]), [orphan]);
        assert.deepEqual(reopened.learn([{ ...orphan, birth: "101" }]), []);
      }
    }
  }
});

test("agents that outlive a crash are ended at the next start", async (t) => {
  const { root } = workshop(t);
  const agent = `
    const child = require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], {
      cwd: require("node:os").tmpdir(), detached: true, stdio: "ignore"
    });
    require("node:fs").writeFileSync("pid", String(child.pid));
    child.unref();
    setTimeout(() => {}, 60000);
  `;
  const program = `import { run } from ${JSON.stringify(new URL("../src/run.mjs", import.meta.url).href)};\nawait run(process.execPath, ["-e", ${JSON.stringify(agent)}], { cwd: ${JSON.stringify(root)}, watch: ${JSON.stringify(join(root, "running", "one.json"))} });`;
  const hub = spawn(process.execPath, ["--input-type=module", "-e", program], { stdio: "ignore" });
  const file = join(root, "pid");
  const pid = await until(() => existsSync(file) && Number(readFileSync(file, "utf8")), "the agent runs");
  await until(() => JSON.parse(readFileSync(join(root, "running", "one.json"), "utf8")).known.length > 0, "it is written down");
  const exited = once(hub, "exit");
  hub.kill("SIGKILL");
  await exited;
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

test("computer and project limits hold across helpers and only allowed AIs claim", (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  const settings = hub.store.settings.value;
  settings.computerWorkers = { "mac-mini": 2, "windows-pc": 2, "other-mac": 2 };
  settings.projectWorkers = { app: 2, other: 2 };
  hub.store.projects.value.other = { key: "OT", ais: ["claude", "codex"] };
  const add = (project) => hub.add({ project, text: "Build it" }).id;
  const [first, second, third] = [add("app"), add("app"), add("app")];
  const [other, extra, last] = [add("other"), add("other"), add("other")];
  const mac = { ai: "claude", totalMemory: 8 };
  const pc = { ai: "codex", totalMemory: 8 };
  const claim = (computer, facts, active = []) => hub.claim(computer, { ...facts, active })?.request;

  const onPC = claim("windows-pc", pc);
  assert.equal(onPC.id, other);
  const onMac = claim("mac-mini", mac);
  assert.equal(onMac.id, first);
  const next = claim("mac-mini", mac, [first]);
  assert.equal(next.id, second);
  assert.equal(claim("other-mac", mac).id, extra);
  assert.equal(hub.request(third).status, "queued");
  assert.equal(hub.request(last).status, "queued");

  assert.throws(() => hub.set({ computer: "mac-mini", adjust: 1 }), /most it handles well/);
  const { undo } = hub.set({ computer: "mac-mini", adjust: -1 });
  assert.throws(() => hub.set({ computer: "mac-mini", adjust: -1 }), /at least one/);
  assert.deepEqual(hub.ping("mac-mini", { jobs: [{ request: first, claim: onMac.claim }, { request: second, claim: next.claim }] }),
    [{ request: first, order: "go on" }, { request: second, order: "go on" }]);
  assert.equal(claim("mac-mini", mac, [first, second]), undefined);
  hub.undo(undo);
  assert.equal(hub.computers().find(({ id }) => id === "mac-mini").slots, 2);

  hub.set({ project: "app", adjust: -1 });
  assert.throws(() => hub.set({ project: "app", adjust: -1 }), /at least one/);
  assert.throws(() => hub.set({ project: "app", ai: "claude", allow: false }), /at least one AI/);
  assert.throws(() => hub.set({ project: "app", ai: "grok", allow: true }), /No computer/);
  assert.throws(() => hub.set({ most: 1 }), /total setting is gone/);
  assert.throws(() => hub.set({ adjust: 1 }), /total setting is gone/);
  assert.throws(() => hub.dropMachine("windows-pc"), /switched-off helper/);
  assert.throws(() => hub.dropMachine("mac-mini"), /switched-off helper/);

  hub.set({ project: "other", adjust: 1 });
  assert.equal(claim("mac-mini", mac, [first, second]), undefined);
  assert.equal(claim("windows-pc", pc, [other]).id, last);
});

test("unfinished tickets can resume when their computer's AI is removed", async (t) => {
  const hub = workshop(t).open();
  const first = hub.add({ project: "app", text: "Finish the first request" });
  hub.add({ project: "app", text: "Start the second request" });
  const { claim } = hub.claim("mac-mini", { ai: "claude" }).request;
  hub.ping("windows-pc", { ai: "codex" });
  hub.set({ project: "app", pausedProject: true });
  hub.set({ project: "app", ai: "codex", allow: true });
  hub.set({ project: "app", ai: "claude", allow: false });
  await hub.report("mac-mini", { request: first.id, claim, kind: "paused", patch: { summary: "Saved work" } });
  hub.set({ project: "app", pausedProject: false });
  const next = hub.claim("windows-pc", { ai: "codex" }).request;
  assert.equal(next.id, first.id);
  assert.equal(next.summary, "Saved work");
  assert.equal(hub.claim("mac-mini", { ai: "claude" }), undefined);
});

test("online helpers cannot be removed with an array in place of their ID", (t) => {
  const hub = workshop(t).open();
  const proof = proofOf("test Windows PC");
  hub.askToJoin({ name: "Windows PC", proof });
  hub.allowMachine(hub.joining()[0]);
  hub.ping("windows-pc", { ai: "codex" });
  assert.throws(() => hub.dropMachine(["windows-pc"]), /computer ID/);
  assert.equal(hub.computers()[0].on, true);
});

test("a removed computer's AI cannot count as a project's last choice", (t) => {
  const hub = workshop(t).open();
  hub.askToJoin({ name: "Grok PC", proof: proofOf("test Grok PC") });
  hub.allowMachine(hub.joining()[0]);
  hub.ping("grok-pc", { ai: "grok" });
  hub.set({ project: "app", ai: "grok", allow: true });

  const later = Date.now() + 120_000;
  t.mock.method(Date, "now", () => later);
  hub.ping("mac-mini", { ai: "claude" });
  const { undo } = hub.dropMachine("grok-pc");
  assert.throws(() => hub.set({ project: "app", ai: "claude", allow: false }), /needs at least one AI/);
  const waiting = hub.add({ project: "app", text: "Build it" });
  assert.equal(hub.claim("mac-mini", { ai: "claude" }).request.id, waiting.id);

  hub.undo(undo);
  hub.set({ project: "app", ai: "claude", allow: false });
  assert.deepEqual(hub.project("app").ais, ["grok"]);
});

test("old settings carry over and All follows changes in computer places", (t) => {
  const shop = workshop(t);
  writeFileSync(join(shop.home, "settings.json"), JSON.stringify({
    most: 1, projectWorkers: { app: 4, stopped: 0 }, computerWorkers: { "windows-pc": 0 },
  }));
  const hub = shop.open();
  hub.store.projects.value.stopped = { key: "SP" };
  const mac = { ai: "claude", totalMemory: 24 };
  hub.ping("mac-mini", mac);
  hub.ping("windows-pc", { ai: "codex", totalMemory: 32 });
  hub.migrateProjectLimits();
  assert.equal(hub.project("app").workers, null);
  assert.equal(hub.project("stopped").workers, 1);
  assert.deepEqual(hub.store.settings.value.pausedProjects, ["stopped"]);
  assert.deepEqual(hub.computers().map(({ slots, paused }) => [slots, paused]), [[4, false], [1, true]]);
  assert.throws(() => hub.set({ project: "app", adjust: 1 }), /all the places/);

  hub.set({ computer: "mac-mini", adjust: 1 });
  hub.store.projects.save();
  assert.equal(shop.open().project("app").workers, null);
  const active = [];
  for (let i = 0; i < 6; i++) hub.add({ project: "app", text: "Build it" });
  for (let i = 0; i < 5; i++) active.push(hub.claim("mac-mini", { ...mac, active }).request.id);
  assert.equal(hub.claim("mac-mini", { ...mac, active }), undefined);
  const learned = hub.set({ project: "app", ai: "codex", allow: true });
  assert.equal(hub.claim("windows-pc", { ai: "codex" }), undefined);
  hub.undo(learned.undo);
  assert.deepEqual(hub.project("app").ais, ["claude"]);
});

test("the Mac mini and Windows PC upgrade from the old two-worker default", (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  hub.store.projects.value.achentic = { key: "ACH" };
  hub.store.projects.value.other = { key: "OT" };
  hub.store.projects.save();
  for (const [home, name] of [[shop.home, "Mac mini"], [shop.root, "Windows PC"]]) {
    writeFileSync(join(home, "computer.json"), JSON.stringify({ ai: { kind: "claude" }, slots: 2, name }));
  }
  for (const [project, count] of [["achentic", 8], ["other", 4], ["app", 1]]) {
    for (let i = 0; i < count; i++) hub.add({ project, text: "Build it" });
  }
  for (const [home, id, expected] of [[shop.home, "mac-mini", 4], [shop.root, "windows-pc", 8]]) {
    const { ai, slots } = computerOf(home);
    const active = [];
    for (let i = 0; i < expected; i++) {
      const assigned = hub.claim(id, { ai: ai.kind, slots, active });
      assert.ok(assigned?.request, `${id} can take worker ${i + 1}`);
      active.push(assigned.request.id);
    }
    assert.equal(hub.claim(id, { ai: ai.kind, slots, active }), undefined);
  }
  assert.deepEqual(hub.computers().map(({ slots }) => slots), [4, 8]);

  for (let i = 0; i < 2; i++) hub.set({ computer: "mac-mini", adjust: -1 });
  const reopened = shop.open();
  reopened.ping("mac-mini", { slots: 2 });
  assert.equal(reopened.computers().find(({ id }) => id === "mac-mini").slots, 2);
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

test("a helper without the GitHub CLI builds with the account of the hub", async (t) => {
  const shop = workshop(t);
  const hub = shop.open({ account: () => ({ name: "Hub", email: "777+hub@users.noreply.github.com" }) });
  const page = createPage({ home: shop.home, hub, door: { admits: async () => "hub" }, releases: { recordOf: () => ({ list: [], held: [] }), busy: new Map(), also: new Map() }, copies: { states: {} } });
  const port = await page.listen(Number(process.env.PORT) || 0, "127.0.0.1");
  shop.ends.push(() => page.close());
  const key = "k".repeat(43);
  const line = remoteLine({ url: `http://127.0.0.1:${port}`, key, name: "PC" });
  hub.askToJoin({ name: "PC", proof: proofOf(key) });
  hub.allowMachine(hub.joining()[0]);
  shop.plan("AP-1", { builder: [{ write: { "words.txt": "new words\n" } }] });
  hub.add({ project: "app", text: "New words" });
  await shop.worker(hub, { hub: line, folder: join(shop.root, "pc") }).start();
  await shop.reaches(hub, "AP-1", "merged");
  assert.equal(await git(join(shop.root, "pc", "work", "app", "clone"), "config", "--local", "user.email"), "777+hub@users.noreply.github.com");
  await assert.rejects(line.hasCommit({ project: "app", sha: "../../user" }), /no commit/);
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
