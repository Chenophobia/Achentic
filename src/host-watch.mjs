import { execFile } from "node:child_process";
import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { freeDiskGb, LEAST_DISK_GB } from "./files.mjs";

const ask = promisify(execFile);
const OUTAGE_MS = 3 * 60_000;
const TIMES_BROKEN = 3;
const STOP_CODES = new Set([0, 130, 137, 143]);
const ENDED = new Set(["exited", "dead"]);
const PS = ["ps", "-a", "--no-trunc", "--format", '[{{json .ID}},{{json .Names}},{{json .State}},{{.Label "achentic.project" | json}},{{.Label "com.docker.compose.project" | json}}]'];
const STATE = ["inspect", "--type", "container", "--format", "[{{json .Id}},{{json .State.Status}},{{json .State.ExitCode}}]"];

export async function dockerList({ file = "docker", args = PS, timeout = 5_000 } = {}) {
  try {
    const { stdout } = await ask(file, args, { timeout, killSignal: "SIGKILL", windowsHide: true, maxBuffer: 2_000_000 });
    return stdout.trimEnd().split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  } catch (error) {
    return error.code === "ENOENT" ? undefined : null;
  }
}

function projectFor(name, label, compose, projects) {
  const names = projects.flatMap((project) => [project.id, project.repo?.split("/").at(-1)].filter(Boolean).map((alias) => ({ project, alias: alias.toLowerCase() })));
  name = name.toLowerCase();
  return projects.find((project) => project.id === label)
    ?? names.find(({ alias }) => alias === name)?.project
    ?? names.find(({ alias }) => alias === compose?.toLowerCase())?.project
    ?? names.sort((a, b) => b.alias.length - a.alias.length).find(({ alias }) => name.startsWith(`${alias}-`) || name.startsWith(`${alias}_`))?.project;
}

async function largestFolders(home) {
  const counted = new Set();
  async function size(path) {
    const stat = await lstat(path).catch(() => undefined);
    if (!stat || stat.isSymbolicLink()) return 0;
    if (stat.isDirectory()) {
      let total = 0;
      for (const name of await readdir(path).catch(() => [])) total += await size(join(path, name));
      return total;
    }
    if (stat.nlink > 1 && stat.ino) {
      const key = `${stat.dev}:${stat.ino}`;
      if (counted.has(key)) return 0;
      counted.add(key);
    }
    return stat.blocks === undefined ? stat.size : stat.blocks * 512;
  }
  const folders = [];
  for (const entry of await readdir(home, { withFileTypes: true })) {
    if (entry.isDirectory()) folders.push({ name: entry.name, bytes: await size(join(home, entry.name)) });
  }
  return folders.sort((a, b) => b.bytes - a.bytes).slice(0, 5).filter(({ bytes }) => bytes > 0)
    .map(({ name, bytes }) => `${name}: ${bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.ceil(bytes / 1e6)} MB`}`);
}

export function createHostWatch({ home, state, active, notice, clock = Date.now, docker = dockerList, free = freeDiskGb }) {
  const missed = new Map();
  let diskDetails;

  async function checkDocker(projects) {
    const at = clock();
    const rows = await docker();
    if (!rows) missed.clear();
    if (rows === undefined) return { blocked: new Set(), report: async () => {} };
    if (rows === null) {
      if (state.value.dockerSince === undefined) {
        state.value.dockerSince = at;
        state.save();
      }
      const blocked = new Set(state.value.dockerProjects);
      for (const project of projects) {
        if ([project.live?.commit, project.live?.deploy].some((command) => /(?:^|[/\\])docker(?:-compose)?(?:\.exe)?$/i.test(command?.[0] ?? ""))) blocked.add(project.id);
      }
      return { blocked, report: async () => {
        if (at - state.value.dockerSince >= OUTAGE_MS) {
          await notice("docker", true, undefined, { title: "Docker is down", text: "Docker has not answered for three minutes.", colour: "red" });
        }
      } };
    }

    const containers = new Map(rows.map(([id, name, status, label, compose]) => [id, { name, status, project: projectFor(name, label, compose, projects) }]));
    const dockerProjects = [...new Set([...containers.values()].map(({ project }) => project?.id).filter(Boolean))].sort();
    if (state.value.dockerSince !== undefined || dockerProjects.join("\n") !== (state.value.dockerProjects ?? []).join("\n")) {
      delete state.value.dockerSince;
      state.value.dockerProjects = dockerProjects;
      state.save();
    }

    return { blocked: new Set(), report: async () => {
      await notice("docker", false, undefined, { title: "Docker is back", text: "Docker is answering again.", colour: "green" });
      for (const key of Object.keys(active)) {
        if (key.startsWith("container:") && !containers.has(key.slice(10))) await notice(key, false);
      }
      for (const id of missed.keys()) {
        if (!containers.has(id)) missed.delete(id);
      }
      const ended = [...containers].filter(([, { status }]) => ENDED.has(status)).map(([id]) => id);
      const inspected = ended.length ? await docker({ args: [...STATE, ...ended] }) : [];
      const states = new Map((inspected ?? []).map(([id, status, code]) => [id, { status, code }]));
      for (const [id, container] of containers) {
        const key = `container:${id}`;
        const { name, project } = container;
        const { status, code } = states.get(id) ?? container;
        const endedWithCode = ENDED.has(status) && Number.isInteger(code);
        if (status !== "restarting" && (!endedWithCode || STOP_CODES.has(code))) {
          missed.delete(id);
          if (status === "running" || (endedWithCode && STOP_CODES.has(code))) await notice(key, false);
          continue;
        }
        const count = Math.min(TIMES_BROKEN, (missed.get(id) ?? 0) + 1);
        missed.set(id, count);
        if (count === TIMES_BROKEN) {
          await notice(key, true, project, { title: "Could not start", text: status === "restarting" ? `${name} keeps restarting.` : `${name} stopped with exit code ${code}.`, colour: "red" });
        }
      }
    } };
  }

  async function disk() {
    const room = free(home);
    if (room >= LEAST_DISK_GB) {
      diskDetails = undefined;
      return notice("disk", false);
    }
    if (active.disk) return;
    diskDetails ??= await largestFolders(home);
    await notice("disk", true, undefined, { title: "Little room", text: [`The hub has ${room} GB free and needs ${LEAST_DISK_GB} GB to build.`, ...diskDetails].join("\n"), colour: "amber" });
  }

  return { checkDocker, disk };
}
