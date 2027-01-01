import { renameSync, writeFileSync } from "node:fs";
import { uptime } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { readJson, run } from "./proc.mjs";
import { alive } from "./state.mjs";

const IDLE_MS = 60 * 60_000;
const END_MS = 5000;
const STEP_MS = 50;
const LSOF_MS = 10_000;
const BOOT_SLACK_S = 60;

export const runningFile = (dir) => join(dir, "preview-running.json");

export function bootTime() {
  try {
    return Math.round(Date.now() / 1000 - uptime());
  } catch {
    return undefined;
  }
}

function beforeReboot({ boot }) {
  const now = bootTime();
  return boot !== undefined && now !== undefined && Math.abs(boot - now) > BOOT_SLACK_S;
}

export function unstampedBeforeReboot({ boot, startedAt }) {
  const now = bootTime();
  return boot === undefined && now !== undefined && Date.parse(startedAt) < (now - BOOT_SLACK_S) * 1000;
}

export function runningPreview(dir) {
  const now = readJson(runningFile(dir));
  return now?.pid > 0 && !beforeReboot(now) && alive(now.pid) ? now : undefined;
}

export function amendPreview(dir, pid, patch) {
  const file = runningFile(dir);
  const now = readJson(file);
  if (now?.pid !== pid) return;
  writeFileSync(`${file}.tmp`, `${JSON.stringify({ ...now, ...patch }, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

function signal(pid, name) {
  try {
    process.kill(-pid, name);
  } catch {
    try {
      process.kill(pid, name);
    } catch {}
  }
}

export function stopPreview(dir) {
  const now = runningPreview(dir);
  if (now === undefined) return false;
  signal(now.pid, "SIGTERM");
  return true;
}

async function groupGone(pid) {
  for (const end = Date.now() + END_MS; alive(-pid) && Date.now() < end; ) await sleep(STEP_MS);
  return !alive(-pid);
}

export async function endPreview(dir) {
  const now = runningPreview(dir);
  if (!stopPreview(dir)) return false;
  if (!(await groupGone(now.pid))) {
    signal(now.pid, "SIGKILL");
    if (!(await groupGone(now.pid))) throw new Error(`the preview of ${now.ticket} did not end`);
  }
  amendPreview(dir, now.pid, { pid: undefined });
  return true;
}

export async function endIdlePreview(dir, { now = Date.now(), lsofBin = "lsof" } = {}) {
  const running = readJson(runningFile(dir));
  if (!(running?.pid > 0) || beforeReboot(running) || unstampedBeforeReboot(running)) return false;
  if (!alive(running.pid)) {
    if (!alive(-running.pid)) amendPreview(dir, running.pid, { pid: undefined });
    return false;
  }
  const port = readJson(join(dir, "preview.json"))?.port;
  if (!Number.isInteger(port)) return false;
  const env = { ...process.env, PATH: `${process.env.PATH}:/usr/sbin` };
  const seen = await run(lsofBin, ["-nP", `-iTCP:${port}`, "-Fn"], { timeoutMs: LSOF_MS, env });
  if (seen.timedOut || seen.killedBy || (seen.code !== 0 && seen.code !== 1)) return false;
  if (seen.stdout.split("\n").some((line) => line.startsWith("n") && line.includes("->"))) {
    amendPreview(dir, running.pid, { usedAt: new Date(now).toISOString() });
    return false;
  }
  const unused = now - Date.parse(running.usedAt ?? running.startedAt) >= IDLE_MS;
  return unused && readJson(runningFile(dir))?.pid === running.pid ? endPreview(dir) : false;
}
