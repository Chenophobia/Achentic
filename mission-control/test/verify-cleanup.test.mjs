import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { tempDir } from "../../orchestrator/test/temp.mjs";

const drive = fileURLToPath(new URL("../../tools/verify/drive.mjs", import.meta.url));

const SERVER = `
import { createServer } from "node:http";
createServer((req, res) => res.end("ok")).listen(Number(process.env.ACHENTIC_MC_PORT), "127.0.0.1");
`;

const chrome = (hangs) => `#!${process.execPath}
import { appendFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
const flag = (name) => process.argv.find((arg) => arg.startsWith(name + "=")).slice(name.length + 1);
writeFileSync(process.argv[1] + ".pid", String(process.pid));
appendFileSync(process.argv[1] + ".pids", process.pid + "\\n");
writeFileSync(join(flag("--user-data-dir"), "profile"), "x");
writeFileSync(join(process.env.MAC_CHROMIUM_TMPDIR, "socket"), "x");
createServer((req, res) => {
  if (req.url === "/json/version") return res.end("{}");
  writeFileSync(process.argv[1] + ".asked", "");
  if (!${hangs}) res.writeHead(500).end();
}).listen(Number(flag("--remote-debugging-port")), "127.0.0.1");
`;

function start(hangs, flow = "disk") {
  const cwd = tempDir("drive-");
  const TMPDIR = tempDir("given-");
  const CHROME_BIN = join(cwd, "chrome.mjs");
  mkdirSync(join(cwd, "mission-control"));
  writeFileSync(join(cwd, "mission-control/server.mjs"), SERVER);
  writeFileSync(CHROME_BIN, chrome(hangs), { mode: 0o755 });
  const child = spawn(process.execPath, [drive, flow], { cwd, env: { ...process.env, TMPDIR, CHROME_BIN }, stdio: ["ignore", "pipe", "inherit"] });
  let out = "";
  child.stdout.on("data", (chunk) => { out += chunk; });
  const ended = new Promise((resolve) => child.once("close", (code) => resolve({ code, out })));
  return { child, ended, TMPDIR, CHROME_BIN };
}

async function until(holds) {
  const end = Date.now() + 15_000;
  while (!holds() && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 25));
  assert.ok(holds());
}

function gone(pid) {
  try {
    process.kill(pid, 0);
    return false;
  } catch {
    return true;
  }
}

test("a check run whose flow fails leaves the temporary folder it was given empty", async () => {
  const { ended, TMPDIR, CHROME_BIN } = start(false);
  const { code, out } = await ended;
  assert.equal(code, 1);
  assert.match(out, /^\[disk\] FAIL: failed to open tab/m);
  assert.ok(existsSync(`${CHROME_BIN}.asked`));
  assert.deepEqual(readdirSync(TMPDIR), []);
});

test("a check run ended by a signal leaves neither a folder nor its browser", async () => {
  const { child, ended, TMPDIR, CHROME_BIN } = start(true);
  await until(() => existsSync(`${CHROME_BIN}.asked`));
  assert.equal(readdirSync(TMPDIR).length, 1);
  child.kill("SIGTERM");
  assert.equal((await ended).code, 1);
  assert.deepEqual(readdirSync(TMPDIR), []);
  await until(() => gone(Number(readFileSync(`${CHROME_BIN}.pid`, "utf8"))));
});

test("two runs are under way at once, so the whole check fits its time limit, and a signal ends both browsers", async (t) => {
  const { child, ended, TMPDIR, CHROME_BIN } = start(true, "arrival");
  t.after(() => child.kill("SIGTERM"));
  const browsers = () => (existsSync(`${CHROME_BIN}.pids`) ? readFileSync(`${CHROME_BIN}.pids`, "utf8").trim().split("\n").map(Number) : []);
  await until(() => browsers().length === 2);
  child.kill("SIGTERM");
  assert.equal((await ended).code, 1);
  assert.deepEqual(readdirSync(TMPDIR), []);
  await until(() => browsers().every(gone));
});
