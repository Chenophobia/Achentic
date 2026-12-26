#!/usr/bin/env node
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { connect, createServer } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import { logAt } from "../sensors/lib/log.mjs";
import { clearAlert, writeAlert } from "./lib/alertfiles.mjs";
import { STATE_FILE, SETTINGS_FILE, answers, checkoutsOf, developmentSettings, refusal, statusLines } from "./lib/development.mjs";
import { freeOf, minFreeGb } from "./lib/disk.mjs";
import { contains, dropCheckout, endProcesses, git, isUnder, quietGit, quietGitRemote, readJson, realOf, repoTitle, tail } from "./lib/proc.mjs";
import { alive } from "./lib/state.mjs";
import { ticketsBetween } from "./lib/versions.mjs";

const FOLLOWED = "refs/achentic/development";
const LOG_LIMIT = 1_000_000;
const END_GRACE_MS = 5000;
const PROBE_MS = 200;
const RETRY_AFTER_LOOKS = 10;
const HOME = process.env.ACHENTIC_HOME ?? join(homedir(), ".achentic");
const EVERY_MS = (Number(process.env.ACHENTIC_DEVELOPMENT_SECONDS) || 30) * 1000;

const copies = new Map();
let stopping = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const short = (commit) => commit.slice(0, 7);

function logTo(copy, text) {
  const file = join(copy.dir, "development.log");
  try {
    appendFileSync(file, text);
    if (statSync(file).size > LOG_LIMIT) writeFileSync(file, readFileSync(file).subarray(-LOG_LIMIT / 2));
  } catch (error) {
    console.error(`${file}: ${error.message}`);
  }
}

const say = (copy, line) => logTo(copy, `${new Date().toISOString()} ${line}\n`);

function record(copy, patch) {
  const file = join(copy.dir, STATE_FILE);
  writeFileSync(`${file}.tmp`, `${JSON.stringify({ ...readJson(file), ...patch, keeper: process.pid }, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

function note(copy, text) {
  if (readJson(join(copy.dir, STATE_FILE))?.note === text) return;
  record(copy, { note: text });
  if (text) say(copy, text);
}

const alertKey = (copy) => `${copy.name}-development`;
const alertState = (copy) => ({ dir: copy.dir, log: (line) => say(copy, line) });

function raise(copy, summary, detail) {
  writeAlert(alertState(copy), alertKey(copy), `${repoTitle(copy.repo, copy.name)}: ${summary}`, detail);
}

function ticketAt(repo, commit) {
  return logAt(repo, commit)[0]?.id ?? ticketsBetween(repo, undefined, commit).at(-1);
}

async function newestTip(copy) {
  const { repo } = copy;
  const base = readJson(join(copy.dir, "orchestrator.json"))?.base ?? "main";
  if (quietGit(repo, "config", "--get", "remote.origin.url") !== undefined) {
    await quietGitRemote(repo, "fetch", "-q", "--no-tags", "--no-write-fetch-head", "--refmap=", "origin", `+refs/heads/${base}:${FOLLOWED}`);
  }
  const [local, remote] = [base, FOLLOWED].map((ref) => quietGit(repo, "rev-parse", "--verify", "-q", `${ref}^{commit}`));
  return !remote || (local && contains(repo, remote, local)) ? local : remote;
}

function listening(port) {
  return new Promise((resolve) => {
    const socket = connect(port, "127.0.0.1");
    socket.on("connect", () => resolve(true));
    socket.on("error", () => resolve(false));
    socket.on("close", () => socket.destroy());
  });
}

function forwarder(copy) {
  return createServer((client) => {
    if (copy.instance === undefined) return client.destroy();
    const upstream = connect(copy.instance.port, "127.0.0.1");
    client.on("error", () => upstream.destroy());
    upstream.on("error", () => client.destroy());
    client.pipe(upstream).pipe(client);
  });
}

function end(copy, folder, children) {
  const real = realOf(folder);
  const groups = new Set(children.map((child) => child.pid));
  const mine = ({ pgid, cwd }) => groups.has(pgid) || isUnder(real, cwd);
  return endProcesses((table) => table.filter(mine), { graceMs: END_GRACE_MS, log: (line) => say(copy, line) });
}

async function clear(copy, slot, child) {
  const tree = join(checkoutsOf(copy.dir), String(slot));
  await end(copy, tree, child ? [child] : []);
  copy.children.delete(child);
  if (existsSync(tree)) dropCheckout(copy.repo, tree);
  rmSync(`${tree}.tmp`, { recursive: true, force: true });
}

function childEnv(settings, port, temp) {
  const inherited = Object.entries(process.env).filter(([name]) => name === "ACHENTIC_HOME" || !name.startsWith("ACHENTIC_"));
  return { ...Object.fromEntries(inherited), HOST: "127.0.0.1", PORT: String(port), DEVELOPMENT_DATA: settings.data, TMPDIR: temp };
}

function launch(copy, settings, tree, port) {
  const child = spawn("sh", ["-c", settings.command], { cwd: tree, detached: true, stdio: ["ignore", "pipe", "pipe"], env: childEnv(settings, port, `${tree}.tmp`) });
  const launched = { child, said: "", ended: undefined };
  const hear = (chunk) => {
    launched.said = `${launched.said}${chunk}`.slice(-4000);
    logTo(copy, chunk);
  };
  child.stdout.on("data", hear);
  child.stderr.on("data", hear);
  child.on("error", (error) => {
    launched.ended = error.message;
  });
  child.on("exit", (code, signal) => {
    launched.ended = signal ?? `exit ${code}`;
    if (copy.instance?.child !== child || stopping) return;
    copy.instance = undefined;
    record(copy, { up: false });
    say(copy, `the copy ended by itself (${launched.ended}); it is started again`);
  });
  return launched;
}

async function waitForAnswer(launched, port, minutes) {
  const deadline = Date.now() + minutes * 60_000;
  while (!stopping && launched.ended === undefined && Date.now() < deadline) {
    if (await answers(`http://127.0.0.1:${port}/`, 5000)) return undefined;
    await sleep(PROBE_MS);
  }
  const why = launched.ended === undefined ? `it did not answer on port ${port} within ${minutes} minutes` : `it ended before it answered (${launched.ended})`;
  return `${why}\n${tail(launched.said, 5)}`;
}

async function start(copy, settings, commit) {
  const slot = copy.instance?.slot === 1 ? 2 : 1;
  const port = settings.port + slot;
  const tree = join(checkoutsOf(copy.dir), String(slot));
  if (copy.instance === undefined) await halt(copy);
  await clear(copy, slot);
  if (await listening(port)) return `port ${port} is taken by another program`;
  say(copy, `starting ${short(commit)} on port ${port}`);
  try {
    mkdirSync(`${tree}.tmp`, { recursive: true });
    mkdirSync(settings.data, { recursive: true });
    git(copy.repo, "worktree", "add", "-q", "--force", "--force", "--detach", tree, commit);
  } catch (error) {
    return error.message;
  }
  if (stopping) return "the keeper is stopping";
  const launched = launch(copy, settings, tree, port);
  copy.children.add(launched.child);
  const problem = await waitForAnswer(launched, port, settings.minutes);
  if (problem !== undefined) {
    await clear(copy, slot, launched.child);
    return problem;
  }
  const old = copy.instance;
  const ticket = ticketAt(copy.repo, commit);
  copy.instance = { slot, port, commit, child: launched.child };
  record(copy, { up: true, commit, ticket, note: undefined });
  say(copy, `${short(commit)}${ticket ? ` (${ticket})` : ""} answers; the copy now runs it`);
  await clear(copy, 3 - slot, old?.child);
  return undefined;
}

async function take(copy, settings, commit) {
  const from = copy.instance?.commit ?? readJson(join(copy.dir, STATE_FILE))?.commit;
  const problem = await start(copy, settings, commit);
  if (stopping) return;
  if (problem === undefined) {
    copy.failed.clear();
    return;
  }
  copy.failed.set(commit, Date.now());
  const fresh = from === commit ? [] : from ? ticketsBetween(copy.repo, from, commit) : [ticketAt(copy.repo, commit)];
  const name = fresh.filter(Boolean).join(", ") || ticketAt(copy.repo, commit) || short(commit);
  const left = copy.instance ? "the one before it keeps running" : "it is down";
  record(copy, { up: copy.instance !== undefined, note: `${name} did not come up, and ${left}: ${problem.split("\n")[0]}` });
  raise(copy, `the development copy did not take ${name}, and ${left}`, problem);
}

function waitsToRetry(copy, commit) {
  const at = copy.failed.get(commit);
  return at !== undefined && (copy.instance !== undefined || Date.now() - at < RETRY_AFTER_LOOKS * EVERY_MS);
}

async function halt(copy) {
  copy.instance = undefined;
  await end(copy, checkoutsOf(copy.dir), [...copy.children]);
  copy.children.clear();
}

async function drop(copy) {
  await halt(copy);
  for (const slot of [1, 2]) await clear(copy, slot);
  copy.server?.close();
  copy.server = undefined;
  rmSync(join(copy.dir, STATE_FILE), { force: true });
  clearAlert(alertState(copy), alertKey(copy));
  copies.delete(copy.name);
}

async function claim(copy, port) {
  if (copy.server !== undefined && copy.port === port) return true;
  if (copy.server !== undefined) {
    await halt(copy);
    copy.server.close();
    copy.server = undefined;
  }
  const server = forwarder(copy);
  const problem = await new Promise((resolve) => {
    server.once("error", resolve);
    server.listen(port, "127.0.0.1", () => resolve(undefined));
  });
  if (problem !== undefined) {
    const keeper = readJson(join(copy.dir, STATE_FILE))?.keeper;
    if (keeper === undefined || keeper === process.pid || !alive(keeper)) {
      record(copy, { up: false, note: `port ${port} cannot be used: ${problem.message}` });
    }
    return false;
  }
  Object.assign(copy, { server, port });
  await halt(copy);
  record(copy, { up: false, note: undefined });
  return true;
}

async function update(copy) {
  const settings = developmentSettings(copy.dir);
  if (settings === undefined) return drop(copy);
  if (settings.problem === undefined && !(await claim(copy, settings.port))) return;
  const problem = settings.problem ?? refusal(settings, copy.dir);
  if (problem !== undefined) {
    if (copy.server !== undefined) await halt(copy);
    record(copy, { up: false });
    if (readJson(join(copy.dir, STATE_FILE)).note !== `refused: ${problem}`) raise(copy, "the development copy refuses to start", problem);
    return note(copy, `refused: ${problem}`);
  }
  const tip = await newestTip(copy);
  const last = readJson(join(copy.dir, STATE_FILE))?.commit;
  if (copy.instance === undefined && last !== undefined && !waitsToRetry(copy, last)) await take(copy, settings, last);
  if (tip === undefined || stopping) return;
  if (tip === copy.instance?.commit) {
    clearAlert(alertState(copy), alertKey(copy));
    return note(copy, undefined);
  }
  if (waitsToRetry(copy, tip)) return;
  const free = freeOf(copy.dir, {});
  if (free < minFreeGb()) return note(copy, `not updating: only ${free} GB is free, under the limit of ${minFreeGb()} GB`);
  await take(copy, settings, tip);
  if (copy.instance?.commit === tip) clearAlert(alertState(copy), alertKey(copy));
}

function projects() {
  if (!existsSync(HOME)) return [];
  return readdirSync(HOME).filter((name) => {
    const dir = join(HOME, name);
    return existsSync(join(dir, "repo")) && (copies.has(name) || [SETTINGS_FILE, STATE_FILE].some((file) => existsSync(join(dir, file))));
  });
}

function look() {
  for (const name of projects()) {
    const dir = join(HOME, name);
    const repo = readFileSync(join(dir, "repo"), "utf8").trim();
    if (!existsSync(repo)) continue;
    if (!copies.has(name)) copies.set(name, { name, dir, repo, children: new Set(), failed: new Map() });
    const copy = copies.get(name);
    if (copy.busy) continue;
    copy.busy = true;
    update(copy)
      .catch((error) => say(copy, `keeper: ${error.stack}`))
      .finally(() => {
        copy.busy = false;
      });
  }
}

async function stop() {
  if (stopping) return;
  stopping = true;
  const claimed = [...copies.values()].filter((copy) => copy.server !== undefined);
  await Promise.all(
    claimed.map(async (copy) => {
      await halt(copy);
      record(copy, { up: false });
    }),
  );
  process.exit(0);
}

if (process.argv[2] === "status") {
  const lines = statusLines(HOME);
  console.log(lines.length > 0 ? lines.join("\n") : "none: no project has a development.json");
} else {
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  console.log(`development copies are kept for the projects under ${HOME}`);
  look();
  setInterval(look, EVERY_MS);
}
