import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync, readlinkSync, rmSync } from "node:fs";

const DRAIN_MS = 2000;
const REAP_GRACE_MS = 5000;

function killGroup(pid, signal) {
  if (pid === undefined) return;
  try {
    process.kill(-pid, signal);
  } catch {}
}

export function run(command, args, { cwd, timeoutMs, env = process.env, signal, input, onSpawn = () => {} }) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env,
      detached: true,
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    });
    child.stdin?.on("error", () => {}).end(input);
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    const onAbort = () => killGroup(child.pid, "SIGKILL");
    if (signal !== undefined) {
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    }
    const settle = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (signal !== undefined) signal.removeEventListener("abort", onAbort);
      resolve({ code: code ?? 1, stdout, stderr, timedOut, killed: code === null });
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
    child.on("exit", (code) => {
      killGroup(child.pid, "SIGTERM");
      setTimeout(() => settle(code), DRAIN_MS).unref();
    });
    child.on("close", settle);
    if (child.pid !== undefined) onSpawn(child.pid);
  });
}

export function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

export function contains(repo, ref, at) {
  return quietGit(repo, "merge-base", "--is-ancestor", ref, at) !== undefined;
}

export function changedFiles(repo, ...range) {
  return git(repo, "diff", "--no-renames", "--name-only", ...range).split("\n").filter(Boolean);
}

export function quietGit(repo, ...args) {
  try {
    return execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return undefined;
  }
}

export function readText(file) {
  return existsSync(file) ? readFileSync(file, "utf8") : undefined;
}

export function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
}

export function dropCheckout(repo, path) {
  if (quietGit(repo, "worktree", "remove", "--force", path) !== undefined) return;
  rmSync(path, { recursive: true, force: true });
  git(repo, "worktree", "prune");
}

export function repoTitle(repo, fallback) {
  let url = "";
  try {
    url = execFileSync("git", ["config", "--get", "remote.origin.url"], { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {}
  const last = url.split(/[/:]/).pop();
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

function parseLsofCwd(output) {
  const found = [];
  let pid;
  for (const line of output.split("\n")) {
    if (line.startsWith("p")) pid = Number(line.slice(1));
    else if (line.startsWith("c") && pid !== undefined) {
      found.push({ pid, command: line.slice(1) });
      pid = undefined;
    }
  }
  return found;
}

function pidsUnderDarwin(dir) {
  try {
    return parseLsofCwd(execFileSync("lsof", ["-a", "-d", "cwd", "+D", dir, "-Fpc"], { encoding: "utf8" }));
  } catch {
    return [];
  }
}

function pidsUnderLinux(dir) {
  const found = [];
  let names;
  try {
    names = readdirSync("/proc");
  } catch {
    return [];
  }
  for (const name of names) {
    if (!/^\d+$/.test(name)) continue;
    try {
      const cwd = readlinkSync(`/proc/${name}/cwd`);
      if (cwd !== dir && !cwd.startsWith(`${dir}/`)) continue;
      found.push({ pid: Number(name), command: readFileSync(`/proc/${name}/comm`, "utf8").trim() });
    } catch {}
  }
  return found;
}

function pidsUnder(dir) {
  return process.platform === "darwin" ? pidsUnderDarwin(dir) : pidsUnderLinux(dir);
}

export function parentOf(pid) {
  try {
    if (process.platform === "darwin") {
      const match = execFileSync("lsof", ["-a", "-p", String(pid), "-d", "cwd", "-FpR"], { encoding: "utf8" }).match(/^R(\d+)$/m);
      return match ? Number(match[1]) : undefined;
    }
    const match = readFileSync(`/proc/${pid}/status`, "utf8").match(/^PPid:\s*(\d+)/m);
    return match ? Number(match[1]) : undefined;
  } catch {
    return undefined;
  }
}

export function pidsSnapshot(dir) {
  return new Set(pidsUnder(dir).map((entry) => entry.pid));
}

export async function reapByCwd(dir, log = () => {}, { graceMs = REAP_GRACE_MS, before, orphansOnly = false } = {}) {
  const self = process.pid;
  const eligible = () =>
    pidsUnder(dir)
      .filter((entry) => entry.pid !== self)
      .filter((entry) => before === undefined || !before.has(entry.pid))
      .filter((entry) => !orphansOnly || parentOf(entry.pid) === 1);
  const first = eligible();
  if (first.length === 0) return;
  for (const { pid, command } of first) {
    try {
      process.kill(pid, "SIGTERM");
      log(`ended pid ${pid} (${command}) with SIGTERM, cwd under ${dir}`);
    } catch {}
  }
  await new Promise((resolve) => setTimeout(resolve, graceMs));
  const left = eligible();
  for (const { pid, command } of left) {
    try {
      process.kill(pid, "SIGKILL");
      log(`ended pid ${pid} (${command}) with SIGKILL, cwd under ${dir}`);
    } catch {}
  }
}
