import { execFile, execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync, readlinkSync, realpathSync } from "node:fs";
import { uptime } from "node:os";
import { delimiter, dirname, join, sep } from "node:path";
import { promisify } from "node:util";
import { readJson, removeAll, writeJson } from "./files.mjs";
import { addToGroup, endGroup, openGroups } from "./windows.mjs";

const ask = promisify(execFile);
const WINDOWS = process.platform === "win32";
const LOOK_MS = WINDOWS ? 10_000 : 2_000;
const GRACE_MS = 3_000;
const KEPT = 8_000_000;
const SAME_START_MS = 2_000;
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
  if (WINDOWS) {
    const script = "Get-CimInstance Win32_Process | ForEach-Object { '{0} {1} {2} {3}' -f $_.ProcessId, $_.ParentProcessId, [math]::Floor($_.WorkingSetSize/1024), ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() }";
    const { stdout } = await ask("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { maxBuffer: KEPT, windowsHide: true });
    return stdout.split(/\r?\n/).filter(Boolean).map((line) => {
      const [pid, parent, kb, started] = line.split(" ").map(Number);
      return { pid, parent, group: 0, kb, started };
    });
  }
  const { stdout } = await ask("ps", ["-axo", "pid=,ppid=,pgid=,rss=,lstart="], { maxBuffer: KEPT, env: { ...process.env, LC_ALL: "C" } });
  return stdout.split("\n").filter((line) => line.trim()).map((line) => {
    const [pid, parent, group, kb, ...started] = line.trim().split(/\s+/);
    return { pid: Number(pid), parent: Number(parent), group: Number(group), kb: Number(kb), started: Date.parse(started.join(" ")) };
  });
}

function workingIn(folder, since, table) {
  if (WINDOWS || !folder || !existsSync(folder)) return [];
  const root = realpathSync(folder);
  const inside = (path) => path === root || path.startsWith(root + sep);
  const candidates = table.filter((one) => one.started + SAME_START_MS >= since);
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

function signal(pid, name) {
  try {
    if (WINDOWS) execFileSync("taskkill", ["/F", "/PID", String(pid)], { stdio: "ignore", windowsHide: true });
    else process.kill(pid, name);
  } catch {}
}

export function family(file, { folder, since = Date.now(), root, known = [] } = {}) {
  const members = new Map(known.map(([pid, started]) => [pid, started]));
  const mine = (one) => members.has(one.pid) && Math.abs(members.get(one.pid) - one.started) <= SAME_START_MS;
  const keep = () => file && writeJson(file, { boot: bootedAt(), folder, since, root, known: [...members] });

  function learn(table) {
    const before = members.size;
    const add = (one) => one.pid !== process.pid && !mine(one) && members.set(one.pid, one.started);
    for (const one of table) if (root !== undefined && (one.pid === root || one.group === root) && one.started + SAME_START_MS >= since) add(one);
    for (let size = -1; size !== members.size; ) {
      size = members.size;
      const parents = new Map(table.filter(mine).map((one) => [one.pid, one.started]));
      for (const one of table) if (one.started + SAME_START_MS >= parents.get(one.parent)) add(one);
    }
    if (members.size !== before) keep();
    return table.filter(mine);
  }

  const group = WINDOWS && file && root !== undefined ? addToGroup(String(root), root).catch(() => false) : undefined;

  async function end() {
    if ((await group) && (await endGroup(String(root)))) return file && removeAll(file);
    for (const name of ["SIGTERM", "SIGKILL"]) {
      const deadline = Date.now() + GRACE_MS;
      do {
        const table = await processes();
        for (const one of workingIn(folder, since, table)) if (one.pid !== process.pid) members.set(one.pid, one.started);
        const left = learn(table);
        if (left.length === 0) break;
        for (const { pid } of left) signal(pid, name);
        await sleep(150);
      } while (Date.now() < deadline);
    }
    return file && removeAll(file);
  }

  keep();
  return { learn, end };
}

export async function endLeftovers(folder) {
  if (!existsSync(folder)) return;
  for (const name of readdirSync(folder).filter((one) => one.endsWith(".json"))) {
    const file = join(folder, name);
    const left = readJson(file, {});
    if (Math.abs(left.boot - bootedAt()) > 60_000) removeAll(file);
    else await family(file, left).end();
  }
}

function tooBig(alive, root, limitKb) {
  const children = (pid) => alive.filter((one) => one.parent === pid && one.pid !== pid);
  const tree = (one) => [one, ...children(one.pid).flatMap(tree)];
  return children(root).map(tree).find((group) => group.reduce((sum, one) => sum + one.kb, 0) > limitKb);
}

export async function run(command, args, options = {}) {
  const { cwd, env = process.env, timeoutMs, idleMs, signal: stop, input, onLine, onSpawn, watch, memoryGb = 4 } = options;
  const [file, list] = program(command, args);
  if (WINDOWS && watch) await openGroups();
  const since = Date.now();
  const child = spawn(file, list, { cwd, env, detached: !WINDOWS, windowsHide: true, stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"] });
  const outcome = { code: undefined, stdout: "", stderr: "", timedOut: false, stopped: false };
  const people = family(watch, { folder: watch && cwd, since, root: child.pid });
  let heard = Date.now();
  let partial = "";
  let ending;
  let closed = false;
  onSpawn?.(child.pid);
  const finish = (why) => {
    if (why) outcome[why] = true;
    ending ??= people.end();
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
  const guard = (async () => {
    while (!closed) {
      await Promise.race([sleep(Math.min(LOOK_MS, idleMs ?? LOOK_MS, timeoutMs ?? LOOK_MS)), exited]);
      if (closed) return;
      const now = Date.now();
      if ((timeoutMs && now - since > timeoutMs) || (idleMs && now - heard > idleMs)) await finish("timedOut");
      if (!watch) continue;
      const alive = people.learn(await processes());
      const heavy = tooBig(alive, child.pid, memoryGb * 1024 * 1024);
      for (const one of heavy ?? []) signal(one.pid, "SIGKILL");
    }
  })().catch((error) => {
    outcome.stderr += `\n${error.message}`;
  });
  outcome.code = await exited;
  closed = true;
  if (watch || ending) await finish();
  await Promise.race([drained, sleep(watch ? 1000 : 5000)]);
  await guard;
  if (partial) onLine?.(partial);
  stop?.removeEventListener("abort", onStop);
  return outcome;
}

export const shell = (line, options) => run(...shellCommand(line), options);

export const tail = (text, count = 40) => text.trimEnd().split("\n").slice(-count).join("\n");
