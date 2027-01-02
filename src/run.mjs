import { execFile, execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, readdirSync, readlinkSync, realpathSync } from "node:fs";
import { uptime } from "node:os";
import { delimiter, dirname, join, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { readJson, removeAll, writeJson } from "./files.mjs";
import { addToGroup, endGroup, gated, openGroups, windowsProcesses } from "./windows.mjs";

const ask = promisify(execFile);
const WINDOWS = process.platform === "win32";
const LOOK_MS = WINDOWS ? 10_000 : 2_000;
const GRACE_MS = 3_000;
const KEPT = 8_000_000;
const RUN_MARK = "ACHENTIC_RUN";
const LINUX = process.platform === "linux";
const PRIVATE = /TOKEN|SECRET|PASSWORD|WEBHOOK|CREDENTIAL|_KEY$|^ACHENTIC_/i;

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function cleanEnv(extra = {}, allowed = []) {
  const kept = Object.entries(process.env).filter(([name]) => allowed.includes(name) || !PRIVATE.test(name));
  return withShell({ ...Object.fromEntries(kept), ...extra });
}

function found(name) {
  if (name.includes("/") || name.includes("\\")) return name;
  const endings = WINDOWS ? [".exe", ".cmd", ""] : [""];
  const places = (process.env.PATH ?? process.env.Path ?? "").split(delimiter).filter(Boolean);
  return places.flatMap((place) => endings.map((ending) => join(place, `${name}${ending}`))).find((file) => existsSync(file)) ?? name;
}

export function shimTarget(file, text) {
  const script = (/"%(?:~dp0|dp0%)\\?([^"%]+\.(?:c|m)?js)"/i.exec(text) ?? /"%_prog%"\s+"%(?:~dp0|dp0%)\\?([^"%]+)"/i.exec(text))?.[1];
  return script && join(dirname(file), ...script.split("\\"));
}

function program(command, args) {
  if (!WINDOWS) return [command, args];
  const file = found(command);
  if (!/\.cmd$/i.test(file)) return [file, args];
  const script = command === "npm" || command === "npx" ? join(dirname(file), "node_modules", "npm", "bin", `${command}-cli.js`) : shimTarget(file, readFileSync(file, "utf8"));
  if (!script || !existsSync(script)) throw new Error(`${command} is installed in a way Achentic cannot start on Windows`);
  return [process.execPath, [script, ...args]];
}

const gitShell = () => [dirname(dirname(found("git"))), process.env.ProgramFiles && join(process.env.ProgramFiles, "Git")].filter(Boolean).map((root) => join(root, "bin", "sh.exe")).find((file) => existsSync(file));

function withShell(env) {
  const shell = WINDOWS && gitShell();
  const name = Object.keys(env).find((one) => one.toLowerCase() === "path");
  return shell && name ? { ...env, [name]: `${env[name]}${delimiter}${dirname(shell)}` } : env;
}

export function shellCommand(line) {
  if (!WINDOWS) return ["sh", ["-c", line]];
  const shell = gitShell();
  if (!shell) throw new Error("Git for Windows is needed, because it brings the shell that runs a project's own commands");
  return [shell, ["-c", line]];
}

async function processes() {
  if (WINDOWS) return windowsProcesses();
  const { stdout } = await ask("ps", ["-axo", "pid=,ppid=,pgid=,rss=,stat=,lstart="], { maxBuffer: KEPT, env: { ...process.env, LC_ALL: "C" } });
  return stdout.split("\n").filter((line) => line.trim()).map((line) => {
    const [pid, parent, group, kb, state, ...started] = line.trim().split(/\s+/);
    return { pid: Number(pid), parent: Number(parent), group: Number(group), kb: Number(kb), state, started: Date.parse(started.join(" ")), birth: LINUX ? linuxBirth(pid) : undefined };
  }).filter((one) => !one.state.startsWith("Z"));
}

function linuxBirth(pid) {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
  } catch {
    return undefined;
  }
}

async function marked(id, table) {
  if (!id || WINDOWS) return [];
  const mark = `${RUN_MARK}=${id}`;
  if (LINUX) {
    const first = Buffer.from(`${mark}\0`);
    const later = Buffer.from(`\0${mark}\0`);
    return table.filter(({ pid }) => {
      try {
        const env = readFileSync(`/proc/${pid}/environ`);
        return env.subarray(0, first.length).equals(first) || env.includes(later);
      } catch {
        return false;
      }
    });
  }
  const commands = async (flags) => {
    const { stdout } = await ask("ps", [flags, "-o", "pid=,command="], { maxBuffer: KEPT });
    return new Map(stdout.split("\n").map((line) => /^\s*(\d+) (.*)$/.exec(line)).filter(Boolean).map(([, pid, command]) => [Number(pid), command]));
  };
  const plain = await commands("-axww");
  const withEnv = await commands("-axEww");
  return table.filter(({ pid }) => {
    const command = plain.get(pid);
    const combined = withEnv.get(pid);
    return command && combined?.startsWith(`${command} `) && combined.slice(command.length + 1).split(/\s+/).includes(mark);
  });
}

function workingIn(folder, since, table) {
  if (WINDOWS || !folder || !existsSync(folder)) return [];
  const root = realpathSync(folder);
  const inside = (path) => path === root || path.startsWith(root + sep);
  const earliest = Math.floor(since / 1000) * 1000 - (LINUX ? 1000 : 0);
  const candidates = table.filter((one) => one.started >= earliest);
  if (existsSync("/proc/self/cwd")) {
    return candidates.filter(({ pid }) => {
      try {
        return inside(readlinkSync(`/proc/${pid}/cwd`));
      } catch {
        return false;
      }
    });
  }
  let out = "";
  try {
    out = execFileSync("/usr/sbin/lsof", ["-a", "-d", "cwd", "-Fpn"], { encoding: "utf8", maxBuffer: KEPT, stdio: ["ignore", "pipe", "ignore"] });
  } catch (error) {
    out = String(error.stdout ?? "");
  }
  const there = new Set();
  let pid;
  for (const line of out.split("\n")) {
    if (line.startsWith("p")) pid = Number(line.slice(1));
    else if (line.startsWith("n") && inside(line.slice(1))) there.add(pid);
  }
  return candidates.filter((one) => there.has(one.pid));
}

const bootedAt = () => Date.now() - uptime() * 1000;

function signal({ pid, birth }, name) {
  if (LINUX && (!birth || linuxBirth(pid) !== birth)) return;
  try {
    process.kill(pid, name);
  } catch {}
}

function stillRunning(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    return process.kill(pid, 0);
  } catch (error) {
    return error.code !== "ESRCH";
  }
}

export function family(file, { folder, since = Date.now(), root, id, known = [], note } = {}) {
  const members = new Map(known.map(([pid, started, birth]) => [pid, { started, birth }]));
  const mine = ({ pid, started, birth }) => {
    const seen = members.get(pid);
    return seen && (LINUX ? birth && seen.birth === birth : seen.started === started);
  };
  const startOf = (one) => LINUX ? Number(one.birth) : one.started;
  const keep = () => file && writeJson(file, { boot: bootedAt(), owner: process.pid, folder, since, id, known: [...members].map(([pid, { started, birth }]) => [pid, started, birth]) });
  const groupName = WINDOWS && file && (id ?? randomUUID());
  let group;
  let learnedRoot = false;

  function attach(pid) {
    root = pid;
    group = WINDOWS && file && pid !== undefined ? addToGroup(groupName, pid).catch(() => false) : undefined;
    return group;
  }

  function learn(table, markedMembers = []) {
    let changed = false;
    function add(one) {
      if (one.pid === process.pid || !(LINUX ? one.birth : Number.isFinite(one.started)) || mine(one)) return false;
      members.set(one.pid, { started: one.started, birth: one.birth });
      changed = true;
      return true;
    }
    if (!learnedRoot && root !== undefined) {
      const current = table.find((one) => one.pid === root && one.parent === process.pid);
      if (current) learnedRoot = add(current) || mine(current);
    }
    for (const one of markedMembers) add(one);
    if (root > 0 && table.some((one) => one.group === root && mine(one))) {
      for (const one of table) if (one.group === root) add(one);
    }
    let found;
    do {
      found = false;
      const parents = new Map(table.filter(mine).map((one) => [one.pid, startOf(one)]));
      for (const one of table) if (startOf(one) >= parents.get(one.parent) && add(one)) found = true;
    } while (found);
    if (changed) keep();
    return table.filter(mine);
  }

  async function end(force = false) {
    if (await group) {
      if (await endGroup(groupName)) return file && removeAll(file);
      note?.("Windows did not confirm that all processes in this run's job ended.");
    }
    const inspect = async () => {
      const table = await processes();
      return { table, left: learn(table, await marked(id, table)) };
    };
    let remaining = await inspect();
    for (const name of force ? ["SIGKILL"] : ["SIGTERM", "SIGKILL"]) {
      const deadline = Date.now() + GRACE_MS;
      while (remaining.left.length) {
        for (const one of remaining.left) signal(one, name);
        await sleep(150);
        remaining = await inspect();
        if (Date.now() >= deadline) break;
      }
    }
    const { table, left } = remaining;
    if (note) {
      for (const one of workingIn(folder, since, table)) {
        if (one.pid !== process.pid && !mine(one)) note(`Left process ${one.pid} running because it could not be tied to this run.`);
      }
      for (const { pid } of left) note(`Process ${pid} still running after cleanup.`);
    }
    if (file && left.length === 0) removeAll(file);
  }

  if (root !== undefined) attach(root);
  keep();
  return { attach, learn, end };
}

export async function endLeftovers(folder, note) {
  if (!existsSync(folder)) return;
  for (const name of readdirSync(folder).filter((one) => one.endsWith(".json"))) {
    const file = join(folder, name);
    const left = readJson(file, {});
    if (!Number.isFinite(left.boot) || Math.abs(left.boot - bootedAt()) > 60_000) removeAll(file);
    else if (!stillRunning(left.owner)) {
      const report = note && ((text) => note(name, text));
      try {
        const known = left.id ? left.known : left.known?.filter(([pid]) => pid === left.root);
        await family(file, { ...left, root: undefined, known, note: report }).end();
      } catch (error) {
        report?.(`Process cleanup could not finish: ${error.message}`);
      }
    }
  }
}

function tooBig(alive, root, limitKb) {
  const children = (pid) => alive.filter((one) => one.parent === pid && one.pid !== pid);
  const tree = (one) => [one, ...children(one.pid).flatMap(tree)];
  return children(root).map(tree).find((group) => group.reduce((sum, one) => sum + one.kb, 0) > limitKb);
}

export async function run(command, args, options = {}) {
  const { cwd, env = process.env, timeoutMs, deadline, idleMs, signal: stop, input, onLine, onSpawn, onCleanup, watch, memoryGb = 4 } = options;
  const [file, list] = program(command, args);
  if (WINDOWS && watch) await openGroups();
  const since = Date.now();
  const id = watch && randomUUID();
  const people = family(watch, { folder: watch && cwd, since, id, note: onCleanup });
  const inJob = WINDOWS && watch;
  const stdio = [input === undefined ? "ignore" : "pipe", "pipe", "pipe"];
  const [commandFile, commandArgs] = inJob ? gated(file, list) : [file, list];
  const child = spawn(commandFile, commandArgs, { cwd, env: id ? { ...env, [RUN_MARK]: id } : env, detached: !WINDOWS, windowsHide: true, stdio: inJob ? [...stdio, "ipc"] : stdio });
  const outcome = { code: undefined, stdout: "", stderr: "", timedOut: false, stopped: false };
  const group = people.attach(child.pid);
  let commandPid = inJob ? undefined : child.pid;
  if (inJob) child.on("message", (pid) => { commandPid = pid; });
  let heard = Date.now();
  let partial = "";
  let ending;
  let closed = false;
  onSpawn?.(child.pid);
  const finish = (why) => {
    if (why) outcome[why] = true;
    ending ??= people.end(why === "expired").catch((error) => {
      const text = `Process cleanup could not finish: ${error.message}`;
      outcome.stderr += `\n${text}`;
      onCleanup?.(text);
    });
    return ending;
  };
  const listen = (stream, name) => stream.setEncoding("utf8").on("data", (chunk) => {
    heard = Date.now();
    outcome[name] = `${outcome[name]}${chunk}`.slice(-KEPT);
    if (name !== "stdout" || !onLine) return;
    const lines = `${partial}${chunk}`.split("\n");
    partial = lines.pop();
    for (const line of lines) onLine(line);
  });
  listen(child.stdout, "stdout");
  listen(child.stderr, "stderr");
  if (input !== undefined) child.stdin.on("error", () => {}).end(input);
  const onStop = () => finish("stopped");
  const timer = deadline === undefined ? undefined : setTimeout(() => finish("expired"), Math.max(0, deadline - performance.now())).unref();
  if (stop?.aborted) onStop();
  stop?.addEventListener("abort", onStop, { once: true });
  const exited = new Promise((resolve) => {
    child.on("error", (error) => {
      outcome.spawnError = error.code;
      outcome.stderr += error.message;
      resolve(-1);
    });
    child.on("exit", (code) => resolve(code ?? -1));
  });
  const drained = new Promise((resolve) => child.on("close", resolve));
  if (inJob && child.pid !== undefined) {
    if (!(await group)) {
      outcome.stderr += "Achentic could not place the command in its Windows job.";
      if (child.connected) child.disconnect();
    } else if (child.connected && !ending) {
      child.send("start", (error) => {
        if (error && child.connected) child.disconnect();
      });
    }
  }
  const guard = (async () => {
    while (!closed) {
      await Promise.race([delay(Math.min(LOOK_MS, idleMs ?? LOOK_MS, timeoutMs ?? LOOK_MS), undefined, { ref: false }), exited]);
      if (closed) return;
      const now = Date.now();
      if ((timeoutMs && now - since > timeoutMs) || (idleMs && now - heard > idleMs)) await finish("timedOut");
      if (!watch) continue;
      const table = await processes();
      if (closed || ending) return;
      const alive = people.learn(table);
      const heavy = commandPid && tooBig(alive, commandPid, memoryGb * 1024 * 1024);
      for (const one of heavy ?? []) signal(one, "SIGKILL");
    }
  })().catch((error) => {
    outcome.stderr += `\n${error.message}`;
  });
  outcome.code = await exited;
  clearTimeout(timer);
  if (deadline !== undefined && performance.now() >= deadline && !ending) finish("expired");
  closed = true;
  if (watch || ending) await finish();
  await Promise.race([drained, delay(watch ? 1000 : 5000, undefined, { ref: false })]);
  await guard;
  if (partial) onLine?.(partial);
  stop?.removeEventListener("abort", onStop);
  return outcome;
}

export const shell = (line, options) => run(...shellCommand(line), options);

export const tail = (text, count = 40) => text.trimEnd().split("\n").slice(-count).join("\n");
