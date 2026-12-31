import { execFile } from "node:child_process";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { cpus, totalmem, freemem } from "node:os";
import { basename, join } from "node:path";
import { promisify } from "node:util";
import { runHolds } from "../../orchestrator/lib/state.mjs";
import { freeOf } from "../../orchestrator/lib/disk.mjs";
import { json, listApps } from "./data.mjs";

const EVERY_MS = 8000;
const COMMAND_MS = 5000;
const GAP_MS = 60_000;
const KEEP_MS = 24 * 60 * 60_000;
const SHOWN_PROGRAMS = 5;
const LEVELS = { 1: "fine", 2: "tight", 4: "critical" };
const NAMES = [
  [/(^|\/)claude$|\/claude\/versions\//, "Claude Code"],
  [/(^|\/)node$/, "Node.js"],
  [/Virtualization\.VirtualMachine/, "Virtual machine"],
  [/(^|\/)WindowServer$/, "Screen drawing (macOS)"],
  [/(^|\/)(mds|mds_stores|mdworker\w*)$/, "Spotlight search"],
  [/(^|\/)kernel_task$/, "The system kernel"],
];

const run = promisify(execFile);
const output = async (command, args) => (await run(command, args, { timeout: COMMAND_MS, maxBuffer: 4_000_000 })).stdout;

export function pagesUsed(text) {
  const pageSize = Number(/page size of (\d+)/.exec(text)?.[1]);
  const pages = (name) => Number(new RegExp(`^${name}:\\s+(\\d+)`, "m").exec(text)?.[1]);
  const used = (pages("Anonymous pages") - pages("Pages purgeable") + pages("Pages wired down") + pages("Pages occupied by compressor")) * pageSize;
  return Number.isFinite(used) ? used : undefined;
}

export function swapUsed(text) {
  const [, value, unit] = /used = ([\d.]+)([KMG])/.exec(text) ?? [];
  return value === undefined ? undefined : Number(value) * 1024 ** ("KMG".indexOf(unit) + 1);
}

export function processList(text) {
  return text.split("\n").flatMap((line) => {
    const found = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/.exec(line);
    return found ? [{ pid: Number(found[1]), ppid: Number(found[2]), bytes: Number(found[3]) * 1024, command: found[4].trim() }] : [];
  });
}

function meminfo(text) {
  const bytes = (name) => Number(new RegExp(`^${name}:\\s+(\\d+) kB`, "m").exec(text)?.[1]) * 1024;
  const used = bytes("MemTotal") - bytes("MemAvailable");
  const swapped = bytes("SwapTotal") - bytes("SwapFree");
  return { used: Number.isFinite(used) ? used : undefined, swapped: Number.isFinite(swapped) ? swapped : undefined };
}

async function darwinMemory(command) {
  const [kernel, pages] = await Promise.all([
    command("sysctl", ["-n", "kern.memorystatus_vm_pressure_level", "vm.swapusage"]),
    command("vm_stat", []),
  ]);
  const [pressure, swap] = kernel.split("\n");
  return { level: LEVELS[Number(pressure)] ?? null, used: pagesUsed(pages), swapped: swapUsed(swap) };
}

function otherMemory() {
  try {
    return { level: null, ...meminfo(readFileSync("/proc/meminfo", "utf8")) };
  } catch {
    return { level: null, used: totalmem() - freemem() };
  }
}

function busy(before, after) {
  const sum = (list) => list.reduce((total, { times }) => ({ all: total.all + Object.values(times).reduce((a, b) => a + b, 0), idle: total.idle + times.idle }), { all: 0, idle: 0 });
  const [from, to] = [sum(before), sum(after)];
  return to.all > from.all ? Math.round(100 * (1 - (to.idle - from.idle) / (to.all - from.all))) : null;
}

export function createProbe({ platform = process.platform, command = output, cores = cpus } = {}) {
  let last = cores();
  return async () => {
    const [memory, processes] = await Promise.all([
      platform === "darwin" ? darwinMemory(command) : otherMemory(),
      command("ps", ["-axo", "pid=,ppid=,rss=,comm="]).then(processList, () => []),
    ]);
    const next = cores();
    const cpu = busy(last, next);
    last = next;
    return { ...memory, total: totalmem(), used: memory.used ?? totalmem() - freemem(), swapped: memory.swapped ?? null, cpu, processes };
  };
}

export function programName(command) {
  const known = NAMES.find(([pattern]) => pattern.test(command));
  if (known) return known[1];
  return /\/([^/]+)\.app\//.exec(command)?.[1] ?? basename(command);
}

function descendants(processes, root) {
  const found = new Set([root]);
  let size = 0;
  while (found.size !== size) {
    size = found.size;
    for (const one of processes) if (found.has(one.ppid) && one.pid > 1) found.add(one.pid);
  }
  return found;
}

function runningBuilds(home) {
  return listApps(home).filter((app) => runHolds(app.dir)).map((app) => {
    const pid = Number(readFileSync(join(app.dir, "lock", "pid"), "utf8"));
    const working = Object.values(json(join(app.dir, "state.json"), {}).working ?? {});
    return { app: app.name, title: app.title, pid, tickets: working.filter((entry) => entry.run === pid).length };
  });
}

export function parts(used, processes, builds) {
  const taken = new Set();
  const built = builds.map(({ app, title, pid }) => {
    const mine = descendants(processes, pid);
    let bytes = 0;
    for (const one of processes) {
      if (!mine.has(one.pid) || taken.has(one.pid)) continue;
      taken.add(one.pid);
      bytes += one.bytes;
    }
    return { app, title, bytes };
  });
  const byName = new Map();
  for (const one of processes) {
    if (taken.has(one.pid)) continue;
    const name = programName(one.command);
    byName.set(name, (byName.get(name) ?? 0) + one.bytes);
  }
  const programs = [...byName].map(([name, bytes]) => ({ name, bytes })).sort((a, b) => b.bytes - a.bytes).slice(0, SHOWN_PROGRAMS);
  const named = [...built, ...programs].reduce((sum, part) => sum + part.bytes, 0);
  const fit = named > used ? used / named : 1;
  const fitted = (part) => ({ ...part, bytes: Math.floor(part.bytes * fit) });
  const shown = { builds: built.map(fitted), programs: programs.map(fitted) };
  return { ...shown, rest: used - [...shown.builds, ...shown.programs].reduce((sum, part) => sum + part.bytes, 0) };
}

export function readHistory(file, now = Date.now()) {
  const spans = json(file, []);
  return Array.isArray(spans) ? spans.filter((span) => now - Date.parse(span.to) < KEEP_MS) : [];
}

export function extend(spans, level, tickets, now) {
  const at = new Date(now).toISOString();
  const last = spans.at(-1);
  const unbroken = last !== undefined && now - Date.parse(last.to) <= GAP_MS;
  if (unbroken && last.level === level) return [...spans.slice(0, -1), { ...last, to: at, tickets: Math.max(last.tickets, tickets) }];
  const closed = unbroken ? [...spans.slice(0, -1), { ...last, to: at }] : spans;
  return [...closed, { level, from: at, to: at, tickets }];
}

export function createMemory({ home, probe, config = {}, readOnly = false, everyMs = EVERY_MS }) {
  const file = join(home, "machine-history.json");
  let latest;
  let timer;
  let stopped = true;

  async function sample() {
    const { processes, level, ...reading } = await probe();
    const builds = runningBuilds(home);
    const now = Date.now();
    let spans = readHistory(file, now);
    if (level !== null) {
      spans = extend(spans, level, builds.reduce((sum, build) => sum + build.tickets, 0), now);
      if (!readOnly) {
        writeFileSync(`${file}.tmp`, JSON.stringify(spans));
        renameSync(`${file}.tmp`, file);
      }
    }
    latest = { ...reading, level, at: now, since: level === null ? undefined : spans.at(-1).from, disk: freeOf(home, config), ...parts(reading.used, processes, builds) };
  }

  async function tick() {
    try {
      await sample();
    } catch (error) {
      console.error(`memory not read: ${error.message}`);
    }
    if (!stopped) timer = setTimeout(tick, everyMs).unref();
  }

  return {
    sample,
    start() {
      stopped = false;
      return tick();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
    current(now = Date.now()) {
      const history = readHistory(file, now).filter((span) => span.level !== "fine");
      return latest === undefined ? { age: null, history } : { ...latest, at: new Date(latest.at).toISOString(), age: now - latest.at, history };
    },
  };
}
