import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { createMissionControl } from "../server.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

let root;
let repo;
let dir;
let port;
const servers = {};

process.env.ACHENTIC_TIDY_DOCKER = "off";

function git(...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function freePort() {
  return new Promise((resolve) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port: found } = probe.address();
      probe.close(() => resolve(found));
    });
  });
}

async function until(check, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return undefined;
}

before(async () => {
  root = tempDir("mc-review-");
  repo = join(root, "work/notes");
  dir = join(root, "home/notes");
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "test ! -e bad\n");
  writeFileSync(join(repo, "tickets/ready/NOT-1.md"), "# Count\n");
  writeFileSync(join(repo, "tickets/ready/NOT-2.md"), "# Later\n");
  writeFileSync(join(repo, "tickets/ready/NOT-7.md"), "# Ship\n");
  git("init", "-q", "-b", "main");
  git("config", "user.name", "t");
  git("config", "user.email", "t@localhost");
  git("add", "-A");
  git("commit", "-q", "-m", "init");
  git("switch", "-q", "-c", "agent/NOT-1");
  writeFileSync(join(repo, "feature.txt"), "x");
  mkdirSync(join(repo, "docs/work/NOT-1/4-test"), { recursive: true });
  writeFileSync(join(repo, "docs/work/NOT-1/4-test/verdict.md"), "Fine, one rough edge on phones.\n\nVERDICT: PASS+NOTES\n");
  git("add", "-A");
  git("commit", "-q", "-m", "work");
  git("switch", "-q", "-c", "agent/NOT-3");
  writeFileSync(join(repo, "feature3.txt"), "y");
  mkdirSync(join(repo, "docs/work/NOT-3/4-test"), { recursive: true });
  writeFileSync(join(repo, "docs/work/NOT-3/4-test/verdict.md"), "Fine.\n\nVERDICT: PASS\n");
  git("add", "-A");
  git("commit", "-q", "-m", "work3");
  git("switch", "-q", "main");
  git("switch", "-q", "-c", "agent/NOT-5");
  git("switch", "-q", "main");
  git("switch", "-q", "-c", "agent/NOT-6");
  writeFileSync(join(repo, "feature6.txt"), "z");
  git("add", "-A");
  git("commit", "-q", "-m", "work6");
  git("switch", "-q", "main");
  writeFileSync(join(dir, "repo"), repo);
  writeFileSync(join(dir, "orchestrator.json"), JSON.stringify({ base: "main", gates: "sh scripts/gates.sh" }));
  writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: { "NOT-1": { status: "review", branch: "agent/NOT-1", verdict: "PASS+NOTES", attempts: 1 }, "NOT-3": { status: "review", branch: "agent/NOT-3", verdict: "PASS", attempts: 1 }, "NOT-5": { status: "blocked", branch: "agent/NOT-5", reason: "Branch already exists" }, "NOT-6": { status: "blocked", branch: "agent/NOT-6", reason: "Branch already exists" }, "NOT-7": { status: "merging", branch: "agent/NOT-7", pr: { number: 42, url: "https://github.test/me/app/pull/42" } } }, days: {} }));
  port = await freePort();
  writeFileSync(join(root, "serve.mjs"), 'import { createServer } from "node:http"; import { readFileSync } from "node:fs"; createServer((q, s) => s.end(`${process.env.PREVIEW_TICKET} ${readFileSync("feature.txt", "utf8")}`)).listen(Number(process.env.PORT), process.env.HOST);\n');
  const config = { home: join(root, "home"), claudeHome: join(root, "claude"), token: "", monitoringTtlMs: 0 };
  for (const [name, extra] of [["held", { applyDecisions: false }], ["live", {}]]) {
    const made = createMissionControl({ ...config, ...extra });
    await new Promise((resolve) => made.listen(0, "127.0.0.1", resolve));
    servers[name] = { made, url: `http://127.0.0.1:${made.address().port}` };
  }
});

after(async () => {
  await fetch(`${servers.live.url}/api/apps/notes/preview/stop`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  for (const { made } of Object.values(servers)) made.close();
  await until(() => !existsSync(join(dir, "lock")), 30_000);
});

const post = (server, path, body, headers = {}) => fetch(`${servers[server].url}/api/apps/notes${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const get = async (path) => (await fetch(`${servers.held.url}/api/apps/notes${path}`)).json();

test("a project with no preview set up shows no link and no previewable tickets", async () => {
  assert.equal((await get("/tickets/NOT-1")).preview.configured, false);
  assert.ok(!(await get("/tickets")).find((item) => item.id === "NOT-1").previewable, "no previewable flag before preview.json exists");
  assert.equal((await get("/tickets/NOT-1")).needsDecision, true, "a ticket ready to merge needs a decision from you");
  assert.equal((await get("/tickets/NOT-2")).needsDecision, false, "a queued ticket needs no decision");
});

test("a ticket waiting on you can be previewed from its own branch", async () => {
  writeFileSync(join(dir, "preview.json"), JSON.stringify({ command: `node ${join(root, "serve.mjs")}`, port, url: "https://preview.example" }));
  const started = await post("live", "/tickets/NOT-1/preview", {});
  assert.equal(started.status, 202);
  const ready = await until(async () => (await get("/tickets/NOT-1")).preview.answering && (await get("/tickets/NOT-1")).preview);
  assert.ok(ready, "the preview answers");
  assert.equal(ready.url, "https://preview.example");
  assert.equal(ready.showing, "NOT-1");
  assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), "NOT-1 x");
  assert.equal(git("status", "--porcelain"), "", "the preview leaves the orchestrator's checkout alone");
  assert.equal(git("branch", "--show-current"), "main");
  assert.equal((await (await post("live", "/preview/stop", {})).json()).stopped, true);
  assert.equal(await until(async () => !(await get("/tickets/NOT-1")).preview.showing), true);
});

test("the ticket list flags which tickets can be previewed", async () => {
  const by = async (id) => (await get("/tickets")).find((item) => item.id === id);
  assert.equal((await by("NOT-1")).previewable, true, "a ticket ready to merge is previewable");
  assert.equal((await by("NOT-6")).previewable, true, "a blocked ticket whose branch has commits past HEAD is previewable");
  assert.ok(!(await by("NOT-5")).previewable, "a blocked ticket with no commits past HEAD is not previewable");
});

test("a decision is only taken for a ticket waiting on you, from the page itself", async () => {
  assert.equal((await post("held", "/tickets/NOT-2/decision", { action: "merge" })).status, 409);
  assert.equal((await post("held", "/tickets/NOT-1/decision", { action: "push" })).status, 400);
  assert.equal((await post("held", "/tickets/NOT-1/decision", { action: "merge" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await post("held", "/tickets/NOT-9/decision", { action: "merge" })).status, 404);
  const held = await post("held", "/tickets/NOT-1/decision", { action: "merge", note: "Looks right on my phone." });
  assert.equal(held.status, 202);
  assert.match((await held.json()).message, /next run/);
  assert.deepEqual(readdirSync(join(dir, "decisions")), ["NOT-1.json"]);
  const listed = (await get("/tickets")).find((item) => item.id === "NOT-1");
  assert.equal(listed.decision.action, "merge");
  assert.equal(listed.decision.note, "Looks right on my phone.");
  assert.equal(git("log", "--oneline", "main").split("\n").length, 1, "the web page never touches git itself");
  rmSync(join(dir, "decisions"), { recursive: true });
});

test("approving a ticket has the orchestrator merge it locally, with no agent and no push", async () => {
  const sent = await post("live", "/tickets/NOT-1/decision", { action: "merge", note: "Ship it." });
  assert.equal(sent.status, 202);
  assert.match((await sent.json()).message, /now/);
  const done = await until(() => readFileSync(join(dir, "orchestrator.log"), { encoding: "utf8", flag: "a+" }).includes("NOT-1: merge done"));
  assert.ok(done, "the orchestrator reports the merge");
  assert.equal((await get("/tickets")).find((item) => item.id === "NOT-1").status, "merged");
  assert.equal(git("show", "main:feature.txt"), "x");
  assert.match(git("show", "main^2~1:docs/work/NOT-1/4-test/verdict.md"), /Ship it\./);
  assert.equal(existsSync(join(dir, "decisions/NOT-1.json")), false);
  assert.equal(git("remote"), "");
  assert.match(git("show", "main:docs/ADR.md"), /^## NOT-1: /m);
  assert.ok(await until(() => git("branch", "--list", "agent/NOT-1") === ""), "the merged branch is tidied away");
});

test("a merged ticket previews the merge commit, not its raw branch", async () => {
  const mergeSha = git("log", "-1", "--merges", "--format=%h", "--grep=agent/NOT-1");
  const branchSha = git("rev-parse", "--short", `${mergeSha}^2`);
  assert.notEqual(mergeSha, branchSha, "the merge commit differs from the branch tip");
  const started = await post("live", "/tickets/NOT-1/preview", {});
  assert.equal(started.status, 202);
  const ready = await until(async () => {
    const p = (await get("/tickets/NOT-1")).preview;
    return p?.answering && p;
  });
  assert.ok(ready, "the merged preview answers");
  assert.equal(ready.showing, "NOT-1");
  assert.equal(ready.commit, mergeSha, "it checked out the merge commit, not the raw branch tip");
  assert.notEqual(ready.commit, branchSha, "it did not preview the raw branch tip");
  assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), "NOT-1 x");
  assert.equal((await (await post("live", "/preview/stop", {})).json()).stopped, true);
  assert.equal(await until(async () => !(await get("/tickets/NOT-1")).preview.showing), true);
});

test("a ticket waiting in its own pull request needs no decision, can still be rejected, but refuses merge and retry", async () => {
  assert.equal((await get("/tickets/NOT-7")).needsDecision, false, "GitHub, not a person, decides a merging ticket's fate");
  assert.equal((await get("/tickets/NOT-7")).status, "merging");
  assert.equal((await post("held", "/tickets/NOT-7/decision", { action: "merge" })).status, 409);
  assert.equal((await post("held", "/tickets/NOT-7/decision", { action: "retry" })).status, 409);
  const rejected = await post("held", "/tickets/NOT-7/decision", { action: "reject", note: "Wrong approach." });
  assert.equal(rejected.status, 202);
  assert.deepEqual(readdirSync(join(dir, "decisions")), ["NOT-7.json"]);
  rmSync(join(dir, "decisions"), { recursive: true });
});

test("the retry endpoint is gone; the page uses the decision endpoint instead", async () => {
  assert.equal((await post("held", "/tickets/NOT-5/retry", {})).status, 404);
});

test("a decision is still carried out when the calling process has its own ACHENTIC_BASE and ACHENTIC_GATES set for a different project", async () => {
  process.env.ACHENTIC_BASE = "master";
  process.env.ACHENTIC_GATES = "exit 1";
  try {
    const sent = await post("live", "/tickets/NOT-3/decision", { action: "merge" });
    assert.equal(sent.status, 202);
    const done = await until(() => readFileSync(join(dir, "orchestrator.log"), { encoding: "utf8", flag: "a+" }).includes("NOT-3: merge done"));
    assert.ok(done, "the orchestrator reports the merge, using this project's own recorded base and gates, not the caller's environment");
    assert.equal((await get("/tickets")).find((item) => item.id === "NOT-3").status, "merged");
    assert.equal(git("show", "main:feature3.txt"), "y");
  } finally {
    delete process.env.ACHENTIC_BASE;
    delete process.env.ACHENTIC_GATES;
  }
});
