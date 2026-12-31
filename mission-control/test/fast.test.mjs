import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { withEntries } from "../../sensors/lib/log.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";
import { bigHome, commit, git, put, running, use } from "./support/big-home.mjs";
import { buildDemoHome } from "./support/demo-home.mjs";

const SERVER = fileURLToPath(new URL("./support/counted-server.mjs", import.meta.url));
const servers = [];

after(() => servers.forEach((child) => child.kill()));

async function serve({ home, claudeHome }) {
  const file = join(tempDir("count-"), "count");
  writeFileSync(file, "");
  const child = spawn(process.execPath, ["--import", SERVER, SERVER], { env: { ...process.env, ACHENTIC_HOME: home, CLAUDE_CONFIG_DIR: claudeHome, COUNT_FILE: file }, stdio: ["ignore", "pipe", "inherit"] });
  servers.push(child);
  const port = await new Promise((resolve) => child.stdout.once("data", (chunk) => resolve(String(chunk).trim())));
  const base = `http://127.0.0.1:${port}`;
  const get = async (path) => (await fetch(`${base}${path}`)).json();
  const page = async () => {
    const [apps] = await Promise.all([get("/api/overview"), get("/api/workforce"), get("/api/machines")]);
    await Promise.all(apps.map((app) => get(`/api/apps/${app.name}/tickets`)));
    await Promise.all(apps.map((app) => get(`/api/apps/${app.name}/monitoring`)));
  };
  const counts = () => readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  const reset = () => writeFileSync(file, "");
  return { base, get, page, counts, reset };
}

const commands = (counts) => counts.filter(([kind]) => kind === "command");
const reads = (counts) => counts.filter(([kind]) => kind === "read");

function demo() {
  return buildDemoHome(tempDir("fast-demo-"));
}

test("with nothing changed, further rounds read no session record and start no git command", async () => {
  const world = demo();
  const server = await serve(world);
  await server.page();
  server.reset();
  for (let round = 0; round < 10; round += 1) await server.page();
  assert.deepEqual(reads(server.counts()).filter(([, file]) => file.startsWith(world.claudeHome)), []);
  assert.deepEqual(commands(server.counts()).filter(([, command]) => command === "git"), []);
  assert.deepEqual(reads(server.counts()).filter(([, file]) => file.includes("/tickets/ready/")), []);
});

test("ten pages asking at once cause no more reading and no more commands than one page", async () => {
  const world = demo();
  const one = await serve(world);
  await one.page();
  const ten = await serve(world);
  await Promise.all(Array.from({ length: 10 }, () => ten.page()));
  assert.ok(reads(ten.counts()).length <= reads(one.counts()).length, `${reads(ten.counts()).length} reads against ${reads(one.counts()).length}`);
  assert.ok(commands(ten.counts()).length <= commands(one.counts()).length, `${commands(ten.counts()).length} commands against ${commands(one.counts()).length}`);
});

test("a later round costs no more with 400 merged tickets than with 100", async () => {
  const later = async (merged) => {
    const server = await serve(bigHome(tempDir(`fast-${merged}-`), merged));
    await server.page();
    server.reset();
    await server.page();
    return { reads: reads(server.counts()).length, commands: commands(server.counts()).length };
  };
  const small = await later(100);
  const large = await later(400);
  assert.ok(large.reads <= small.reads, `${large.reads} reads against ${small.reads}`);
  assert.ok(large.commands <= small.commands, `${large.commands} commands against ${small.commands}`);
});

test("a growing 30 MB session record is read only where it grew, and shows what a whole read shows", async () => {
  const world = bigHome(tempDir("fast-grow-"), 1);
  const record = running(world, "BIG-2", 30_000_000);
  const server = await serve(world);
  await server.page();
  server.reset();
  appendFileSync(record, `${use("Bash", { command: "npm run the-new-line" })}\n`);
  await server.page();
  const read = reads(server.counts()).filter(([, file]) => file === record).reduce((total, [, , bytes]) => total + bytes, 0);
  assert.ok(read > 0 && read < 1_000_000, `${read} bytes read`);
  const shown = async (from) => {
    const [list, one, log, overview] = await Promise.all(["/api/apps/big/tickets", "/api/apps/big/tickets/BIG-2", "/api/apps/big/tickets/BIG-2/log", "/api/overview"].map(from.get));
    return { list, one, log, now: overview[0].now };
  };
  const grown = await shown(server);
  assert.match(JSON.stringify(grown), /the-new-line/);
  assert.deepEqual(grown, await shown(await serve(world)));
});

test("a change shows in the next answer", async () => {
  const world = bigHome(tempDir("fast-change-"), 1);
  const record = running(world, "BIG-2", 1000);
  const server = await serve(world);
  const list = async () => Object.fromEntries((await server.get("/api/apps/big/tickets")).map((ticket) => [ticket.id, ticket]));
  const card = async () => (await server.get("/api/overview"))[0];
  const say = (text) => appendFileSync(join(world.dir, "orchestrator.log"), `${new Date().toISOString()} ${text}\n`);
  await server.page();

  assert.equal((await list())["BIG-2"].phase, 1);
  say("BIG-2 Running: attempt 1 · gates passed");
  assert.equal((await list())["BIG-2"].phase, 3);
  appendFileSync(record, `${use("Bash", { command: "a-fresh-command" })}\n`);
  assert.match((await card()).now[0].action.text, /a-fresh-command/);
  rmSync(join(world.dir, "lock"), { recursive: true });
  assert.deepEqual((await card()).now, []);

  put(join(world.dir, "decisions/BIG-2.json"), JSON.stringify({ action: "retry", note: "again" }));
  assert.equal((await list())["BIG-2"].decision.action, "retry");
  put(join(world.repo, "docs/ADR.md"), withEntries(readFileSync(join(world.repo, "docs/ADR.md"), "utf8"), [{ id: "BIG-2", title: "Running", date: "2026-11-24", sentence: "It runs.", decided: [] }]));
  commit(world.repo, "BIG-2 merged");
  assert.equal((await list())["BIG-2"].status, "merged");

  put(join(world.repo, "tickets/ready/BIG-9.md"), "# Added by hand\n");
  assert.equal((await list())["BIG-9"].status, "queued");
  rmSync(join(world.repo, "tickets/ready/BIG-9.md"));
  assert.equal((await list())["BIG-9"], undefined);
  put(join(world.dir, "inbox/1-an-idea.md"), "# An idea\n");
  assert.equal((await list())["1-an-idea"].status, "waiting");

  assert.equal((await card()).release.version, undefined);
  git(world.repo, "tag", "v1.0.0");
  put(join(world.dir, "releases.json"), JSON.stringify({ releases: [{ version: "1.0.0", status: "live", changes: ["BIG-1", "BIG-2"] }], live: "1.0.0" }));
  assert.equal((await card()).release.version, "1.0.0");
});

test("the page, an icon and a wrong address are answered while a large home is still being worked out", async () => {
  const world = bigHome(tempDir("fast-busy-"), 400);
  const log = join(world.dir, "orchestrator.log");
  const text = readFileSync(log, "utf8");
  rmSync(log);
  execFileSync("mkfifo", [log]);
  const server = await serve(world);
  let done = false;
  const data = server.get("/api/overview").then((answer) => {
    done = true;
    return answer;
  });
  const writer = await open(log, "w");
  try {
    const signal = AbortSignal.timeout(20_000);
    const statuses = await Promise.all(["/", "/icon.svg", "/nothing-here"].map(async (path) => (await fetch(`${server.base}${path}`, { signal })).status));
    assert.deepEqual(statuses, [200, 200, 404]);
    assert.equal(done, false);
  } finally {
    writeFileSync(`${log}.after`, text);
    renameSync(`${log}.after`, log);
    await writer.writeFile(text);
    await writer.close();
  }
  assert.equal((await data).length, 1);
});
