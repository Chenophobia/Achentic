import { execFileSync, spawn } from "node:child_process";
import { readFileSync, readdirSync, readlinkSync } from "node:fs";

const DRAIN_MS = 2000;
const REAP_GRACE_MS = 5000;

function killGroup(pid, signal) {
  if (pid === undefined) return;
  try {
    process.kill(-pid, signal);
  } catch {}
}

export function run(command, args, { cwd, timeoutMs, env = process.env }) {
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
    const settle = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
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
      setTimeout(() => settle(code ?? 1), DRAIN_MS).unref();
    });
    child.on("close", (code) => settle(code ?? 1));
  });
}

export function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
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
