import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { parentPort } from "node:worker_threads";
import { jsonRows } from "./jsonl.mjs";
import { gitKept, kept } from "./kept.mjs";
import { alive } from "./state.mjs";

const DRAIN_MS = 2000;
const REAP_GRACE_MS = 5000;
const HALT_GRACE_MS = 2000;
export const GONE_MS = 2000;
export const LOOK_MS = 50;
const SWEEP_MS = 250;
const BIRTH_SLACK_MS = 2000;
const REMOTE_TIMEOUT_MS = 10 * 60_000;

const live = new Set();
const descendants = new Set();
const shared = { left: new Map(), signalled: new Map() };
let halting = false;
let lastRemote = Promise.resolve();

export function freezeIfHalted() {
  return halting ? new Promise(() => {}) : Promise.resolve();
}

function killGroup(pid, signal) {
  if (pid === undefined) return;
  try {
    process.kill(-pid, signal);
  } catch {}
}

export function run(command, args, { cwd, timeoutMs, env = process.env, signal, onSpawn = () => {} }) {
  if (halting) return freezeIfHalted();
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    const onAbort = () => killGroup(child.pid, "SIGKILL");
    if (signal !== undefined) {
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    }
    const settle = (code, killedBy) => {
      if (settled || halting) return;
      settled = true;
      live.delete(child.pid);
      clearTimeout(timer);
      if (signal !== undefined) signal.removeEventListener("abort", onAbort);
      resolve({ code, killedBy, stdout, stderr, timedOut });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killGroup(child.pid, "SIGKILL");
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      stderr += String(error);
      settle(127);
    });
    child.on("exit", (code, killedBy) => {
      killGroup(child.pid, "SIGTERM");
      setTimeout(() => settle(code ?? 1, killedBy ?? undefined), DRAIN_MS).unref();
    });
    child.on("close", (code, killedBy) => settle(code ?? 1, killedBy ?? undefined));
    if (child.pid === undefined) return;
    live.add(child.pid);
    onSpawn(child.pid);
  });
}

const CHANGES = new Set(["add", "checkout", "cherry-pick", "commit", "merge", "mv", "rebase", "reset", "rm", "stash", "switch"]);
let watched;

export function watchCheckout(repo, file) {
  watched = { repo, file };
}

function markUntilIdle(repo, [verb, mode]) {
  if (repo !== watched?.repo || !CHANGES.has(verb) || mode === "list") return;
  const { file } = watched;
  writeFileSync(file, "");
  setImmediate(() => rmSync(file, { force: true }));
}

export function git(repo, ...args) {
  markUntilIdle(repo, args);
  return execFileSync(gitProgram(), args, { cwd: repo, encoding: "utf8", detached: true }).trim();
}

async function runRemote(repo, args) {
  const outcome = await run(gitProgram(), args, { cwd: repo, timeoutMs: REMOTE_TIMEOUT_MS });
  if (outcome.code === 0 && !outcome.timedOut) return outcome.stdout.trim();
  throw new Error(`Command failed: git ${args.join(" ")}\n${outcome.timedOut ? "timed out" : outcome.stderr}`);
}

export function gitRemote(repo, ...args) {
  const done = lastRemote.then(() => runRemote(repo, args));
  lastRemote = done.catch(() => {});
  return done;
}

export function quietGitRemote(repo, ...args) {
  return gitRemote(repo, ...args).catch(() => undefined);
}

export function contains(repo, ref, at) {
  return quietGit(repo, "merge-base", "--is-ancestor", ref, at) !== undefined;
}

export const lines = (text) => String(text ?? "").split("\n").filter(Boolean);

export function namesIn(folder) {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
}

export function changedFiles(repo, ...range) {
  return lines(git(repo, "diff", "--no-renames", "--name-only", ...range));
}

function askGit(repo, args) {
  markUntilIdle(repo, args);
  try {
    return execFileSync(gitProgram(), args, { cwd: repo, encoding: "utf8", detached: true, stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return undefined;
  }
}

export function quietGit(repo, ...args) {
  return gitKept(repo, args.join("\0"), () => askGit(repo, args));
}

export function gitBlobs(repo, names) {
  if (names.length === 0) return [];
  const out = execFileSync("git", ["cat-file", "--batch"], { cwd: repo, input: `${names.join("\n")}\n`, maxBuffer: 1 << 28, detached: true });
  let at = 0;
  return names.map(() => {
    const end = out.indexOf("\n", at);
    const size = out.toString("utf8", at, end).match(/^[0-9a-f]+ \w+ (\d+)$/)?.[1];
    at = end + 1;
    if (size === undefined) return undefined;
    const text = out.toString("utf8", at, at + Number(size)).trim();
    at += Number(size) + 1;
    return text;
  });
}

export function readText(file) {
  return kept(file);
}

export function readJson(file) {
  try {
    return kept(file, JSON.parse);
  } catch {
    return undefined;
  }
}

export const jsonLines = (file) => jsonRows(readText(file));

export function checkedOut(repo, branch) {
  return git(repo, "worktree", "list", "--porcelain").split("\n").includes(`branch refs/heads/${branch}`);
}

export function dropCheckout(repo, path) {
  if (quietGit(repo, "worktree", "remove", "--force", path) !== undefined) return;
  rmSync(path, { recursive: true, force: true });
  git(repo, "worktree", "prune");
}

export function repoTitle(repo, fallback) {
  const last = (quietGit(repo, "config", "--get", "remote.origin.url") ?? "").split(/[/:]/).pop();
  return last ? last.replace(/\.git$/, "") : fallback;
}

export function portEnv(config) {
  if (config.port === undefined) return process.env;
  const env = {
    ...process.env,
    PORT: String(config.port),
    ACHENTIC_PORT: String(config.port),
    ACHENTIC_MC_PORT: String(config.port + 1),
    ACHENTIC_MC_HOST: "127.0.0.1",
  };
  if (config.attemptHome !== undefined) env.ACHENTIC_HOME = config.attemptHome;
  return env;
}

export function tail(text, lines) {
  return text.trimEnd().split("\n").slice(-lines).join("\n");
}

const FAIL_MARK = /fail|not ok|error:|assertionerror|✖/i;
const ZERO_SUMMARY = /\bfail(?:ed|ure)?s?\s*[:=]?\s*0\b|\b0\s*fail(?:ed|ure)?s?\b/i;
const FLOW_START = /^\s*(\[[^\]]*\]|ok\b|not ok\b)/i;
const LOG_LINE = /^([^\t]+)\t([^\t]+)\t(\S+) (.*)$/;
const FINDING_LIMIT = 120;
const SUMMARY_LINES = 15;
const BLOCK_LINES = 20;

function parseLogLine(line) {
  const match = LOG_LINE.exec(line);
  return match ? { job: match[1], text: match[4] } : { job: undefined, text: line };
}

function isFailureLine(text) {
  return FAIL_MARK.test(text) && !ZERO_SUMMARY.test(text);
}

function failureIndices(parsed) {
  const picked = new Set();
  parsed.forEach((entry, i) => {
    if (picked.has(i) || !isFailureLine(entry.text)) return;
    picked.add(i);
    for (let j = i + 1, added = 0; j < parsed.length && added < BLOCK_LINES && !FLOW_START.test(parsed[j].text); j += 1, added += 1) {
      picked.add(j);
    }
  });
  return [...picked].sort((a, b) => a - b);
}

function render(parsed, indices) {
  const lines = [];
  let job;
  let previous = -2;
  for (const i of indices) {
    const entry = parsed[i];
    if (entry.job !== undefined && (entry.job !== job || i !== previous + 1)) {
      lines.push(entry.job);
      job = entry.job;
    }
    lines.push(entry.text);
    previous = i;
  }
  return lines;
}

export function finding(raw) {
  const parsed = raw.trimEnd().split("\n").map(parseLogLine);
  const indices = failureIndices(parsed);
  if (indices.length === 0) return tail(raw, 60);
  const kept = indices.slice(0, FINDING_LIMIT);
  const lines = render(parsed, kept);
  if (indices.length > kept.length) lines.push(`(${indices.length - kept.length} more failing line(s) left out)`);
  const keptSet = new Set(kept);
  for (let i = Math.max(0, parsed.length - SUMMARY_LINES); i < parsed.length; i += 1) {
    if (!keptSet.has(i)) lines.push(parsed[i].text);
  }
  return lines.join("\n");
}

export const system = { platform: process.platform, run: spawnSync };

let realGit;

export function gitProgram() {
  if (system.platform !== "darwin") return "git";
  const first = (process.env.PATH ?? "").split(":").find((dir) => dir !== "" && existsSync(`${dir}/git`));
  if (first !== "/usr/bin") return "git";
  realGit ??= system.run("/usr/bin/xcrun", ["-f", "git"], { encoding: "utf8" }).stdout?.trim() || "git";
  return realGit;
}

const LSOF_FIELDS = { R: "ppid", g: "pgid", c: "command", n: "cwd" };
const PS_ROW = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+([\d:-]+)\s+(.*?)\s*$/;
const ETIME_UNITS = [1, 60, 3600, 86400];

function ask(command, args) {
  return system.run(command, args, { encoding: "utf8", env: { ...process.env, LC_ALL: "en_US.UTF-8" }, maxBuffer: 1 << 26 });
}

function lsof(...which) {
  const answer = ask("/usr/sbin/lsof", ["-w", ...which, "-d", "cwd", "-FpRgcn"]);
  const found = [];
  for (const line of (answer.stdout ?? "").split("\n")) {
    const [kind, value] = [line[0], line.slice(1)];
    if (kind === "p") found.push({ pid: Number(value), cwd: undefined });
    else if (kind in LSOF_FIELDS) found.at(-1)[LSOF_FIELDS[kind]] = "Rg".includes(kind) ? Number(value) : value;
  }
  return found.filter(({ pid }) => pid !== answer.pid);
}

const elapsedMs = (etime) => etime.split(/[-:]/).reverse().reduce((sum, part, i) => sum + Number(part) * ETIME_UNITS[i] * 1000, 0);

function listedByPs() {
  const answer = ask("/bin/ps", ["-A", "-o", "pid=,ppid=,pgid=,uid=,state=,etime=,ucomm="]);
  const at = Date.now();
  const rows = (answer.stdout ?? "").split("\n").flatMap((line) => {
    const match = PS_ROW.exec(line);
    if (match === null) return [];
    const [, pid, ppid, pgid, uid, state, etime, command] = match;
    return [{ uid: Number(uid), state, entry: { pid: Number(pid), ppid: Number(ppid), pgid: Number(pgid), command, started: at - elapsedMs(etime) } }];
  });
  if (!rows.some(({ entry }) => entry.pid === process.pid)) return undefined;
  const me = process.getuid();
  return rows.filter(({ uid, state, entry }) => entry.pid !== answer.pid && !state.startsWith("Z") && (me === 0 || uid === me)).map(({ entry }) => entry);
}

const processesOnDarwin = () => listedByPs() ?? lsof();

function withFolders(entries) {
  const unknown = entries.filter((entry) => !("cwd" in entry));
  if (unknown.length === 0) return entries;
  const folders = new Map(lsof("-a", "-p", unknown.map(({ pid }) => pid).join(",")).map(({ pid, cwd }) => [pid, cwd]));
  for (const entry of unknown) entry.cwd = folders.get(entry.pid);
  return entries;
}

function processesOnLinux() {
  return readdirSync("/proc").filter((name) => /^\d+$/.test(name)).flatMap((name) => {
    try {
      const stat = readFileSync(`/proc/${name}/stat`, "utf8");
      const end = stat.lastIndexOf(")");
      const [, ppid, pgid] = stat.slice(end + 2).split(" ");
      return [{ pid: Number(name), ppid: Number(ppid), pgid: Number(pgid), command: stat.slice(stat.indexOf("(") + 1, end), cwd: readlinkSync(`/proc/${name}/cwd`).replace(/ \(deleted\)$/, "") }];
    } catch {
      return [];
    }
  });
}

const processes = () => (system.platform === "darwin" ? processesOnDarwin() : processesOnLinux());

let latest;

function listed(fresh) {
  if (fresh || latest === undefined || Date.now() - latest.at > LOOK_MS) latest = { table: processes(), at: Date.now() };
  return latest.table;
}

export function realOf(path) {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

export const isUnder = (dir, path) => path === dir || path?.startsWith(`${dir}/`) === true;

function bornOf(dir) {
  try {
    return statSync(dir).birthtimeMs;
  } catch {
    return 0;
  }
}

export function pidsUnder(dir, table = processes(), may = () => true) {
  const real = realOf(dir);
  const since = bornOf(real) - BIRTH_SLACK_MS;
  return withFolders(table.filter((entry) => may(entry) && !(entry.started < since))).filter(({ cwd }) => isUnder(real, cwd));
}

export const parentOf = (pid) => processes().find((entry) => entry.pid === pid)?.ppid;

export function pidsSnapshot() {
  return new Set(processes().map(({ pid }) => pid));
}

export function withFamily(found, table) {
  const others = table.filter(({ pid }) => pid > 1 && pid !== process.pid);
  for (let size = -1; size !== found.size; ) {
    size = found.size;
    for (const { pid, ppid, pgid } of others) if (found.has(ppid) || found.has(pgid)) found.add(pid);
  }
  return others.filter(({ pid }) => found.has(pid));
}

export function mirror([name, key, value]) {
  if (value === undefined) shared[name].delete(key);
  else shared[name].set(key, value);
}

function share(...change) {
  mirror(change);
  parentPort?.postMessage(change);
}

export async function endProcesses(pick, { graceMs, log, found = new Set(), signalled = new Map() }) {
  const frozen = halting;
  const look = (fresh) => {
    const table = listed(fresh);
    for (const { pid } of pick(table.filter(({ pid }) => !found.has(pid)))) if (pid > 1 && pid !== process.pid) found.add(pid);
    for (const pid of signalled.keys()) found.add(pid);
    const now = withFamily(found, table);
    for (const [pid, command] of signalled) {
      if (now.some((entry) => entry.pid === pid)) continue;
      log(`ended pid ${pid} (${command})`);
      signalled.delete(pid);
      share("signalled", pid);
    }
    return now;
  };
  let left = look(true);
  for (const [signal, waitMs] of [["SIGTERM", graceMs], ["SIGKILL", GONE_MS], ["SIGKILL", 0]]) {
    for (const { pid, command } of left) {
      try {
        process.kill(pid, signal);
        signalled.set(pid, command);
        share("signalled", pid, command);
      } catch {}
    }
    for (let end = Date.now() + waitMs, swept = Date.now(); left.length > 0 && Date.now() < end; ) {
      await new Promise((resolve) => setTimeout(resolve, LOOK_MS));
      const gone = !left.some(({ pid }) => alive(pid));
      if (!gone && Date.now() < Math.min(swept + SWEEP_MS, end)) continue;
      swept = Date.now();
      left = look(gone);
    }
  }
  if (!frozen) await freezeIfHalted();
}

function under(dir, table, { before = new Set(), orphansOnly = false, only } = {}) {
  return pidsUnder(dir, table, ({ pid, ppid, command }) => !before.has(pid) && (!orphansOnly || ppid === 1) && (only === undefined || command === only));
}

function leftBy({ temp, tree, before, stayed }, table) {
  const among = stayed === undefined ? table : table.filter(({ pid }) => stayed.has(pid));
  return [...pidsUnder(temp, among), ...(tree === undefined ? [] : under(tree, among, { before, orphansOnly: true }))];
}

const allLeft = (table) => [...shared.left.values()].flatMap((one) => leftBy(one, table));

export function leftoversOf(folder, checkout) {
  const temp = realOf(folder);
  const tree = checkout === undefined ? undefined : realOf(checkout);
  const entry = { temp, tree, before: tree === undefined ? new Set() : pidsSnapshot() };
  share("left", temp, entry);
  return {
    end: (log) => endProcesses((table) => leftBy(entry, table), { graceMs: HALT_GRACE_MS, log }),
    settle: () => {
      const stayed = new Set(leftBy(entry, processes()).map(({ pid }) => pid));
      share("left", temp, stayed.size > 0 ? { ...entry, stayed } : undefined);
    },
  };
}

export async function halt(log) {
  halting = true;
  await endProcesses(allLeft, { graceMs: HALT_GRACE_MS, log: (line) => log(`${line}, the run was stopped`), found: live });
}

export function noteDescendants(table = processes()) {
  for (const { pid, ppid } of table) if (ppid === process.pid) descendants.add(pid);
  return withFamily(descendants, table);
}

export function endRest(log) {
  const pick = (table) => [...noteDescendants(table), ...allLeft(table)];
  return endProcesses(pick, { graceMs: 0, log: (line) => log(`${line}, still running as the run ended`), found: descendants, signalled: shared.signalled });
}

export function reapByCwd(dir, log = () => {}, { graceMs = REAP_GRACE_MS, ...which } = {}) {
  return endProcesses((table) => under(dir, table, which), { graceMs, log: (line) => log(`${line}, left behind, cwd under ${dir}`) });
}

export function loosePaths(repo) {
  return git(repo, "status", "--porcelain").split("\n").map((line) => line.trim().replace(/^\S+\s+/, "").split(" -> ").at(-1)).filter(Boolean);
}
