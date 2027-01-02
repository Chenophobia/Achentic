import { execFile, spawn } from "node:child_process";
import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { freeDiskGb, LEAST_DISK_GB } from "./files.mjs";

const ask = promisify(execFile);
const OUTAGE_MS = 3 * 60_000;
const PS = ["ps", "-a", "--no-trunc", "--format", '{{.ID}}\t{{.Names}}\t{{.State}}\t{{.Status}}\t{{.Label "achentic.project"}}\t{{.Label "com.docker.compose.project"}}'];
const STATE = ["inspect", "--type", "container", "--format", "{{.Id}}\t{{.State.Status}}\t{{.State.ExitCode}}\t{{.State.OOMKilled}}\t{{.State.FinishedAt}}\t{{.State.StartedAt}}\t{{if .State.Error}}error{{end}}"];
const EVENTS = '{{.TimeNano}}{{if and (eq .Type "container") (or (eq .Action "die") (eq .Action "stop"))}}\t{{.Action}}\t{{.Actor.ID}}{{end}}';

function listenDocker(receive, disconnected) {
  const child = spawn("docker", ["events", "--filter", "type=container", "--filter", "event=kill", "--filter", "event=die", "--filter", "event=stop",
    "--format", "{{.TimeNano}}\t{{.Action}}\t{{.Actor.ID}}"], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
  child.on("error", () => {});
  createInterface({ input: child.stdout }).on("line", (line) => {
    const [time, action, id] = line.split("\t");
    if (/^[a-f0-9]{64}$/.test(id ?? "") && Number.isFinite(Number(time))) receive([Number(time) / 1e6, action, id]);
  });
  const closed = new Promise((resolve) => child.once("close", resolve));
  closed.then(disconnected);
  return async () => {
    child.kill("SIGKILL");
    await closed;
  };
}

export async function dockerList({ file = "docker", args = PS, timeout = 5_000 } = {}) {
  try {
    const { stdout } = await ask(file, args, { timeout, killSignal: "SIGKILL", windowsHide: true, maxBuffer: 2_000_000 });
    return stdout.trimEnd().split(/\r?\n/).filter(Boolean).map((line) => line.split("\t"));
  } catch (error) {
    return error.code === "ENOENT" ? undefined : null;
  }
}

function projectFor(name, label, compose, projects) {
  if (label) return projects.find((project) => project.id === label);
  const names = projects.flatMap((project) => [project.id, project.repo?.split("/").at(-1)].filter(Boolean).map((alias) => ({ project, alias: alias.toLowerCase() })));
  name = name.toLowerCase();
  return names.find(({ alias }) => alias === name)?.project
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

export function createHostWatch({ home, state, active, notice, clock = Date.now, docker = dockerList, listen = listenDocker, free = freeDiskGb }) {
  const observed = (state.value.dockerEvents ??= {});
  let diskDetails;
  let listening;
  let stopped = false;

  function remember([time, action, id]) {
    const events = (observed[id] ??= {});
    if ((events[action] ?? 0) >= time) return;
    events[action] = time;
    try {
      state.save();
    } catch {}
  }

  async function checkDocker(projects) {
    const at = clock();
    const rows = await docker();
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

    if (!stopped && !listening) listening = listen(remember, () => { listening = undefined; });
    const containers = new Map(rows.map(([id, name, status, detail, label, compose]) => [id, { name, status, detail, project: projectFor(name, label, compose, projects) }]));
    const dockerProjects = [...new Set([...containers.values()].map(({ project }) => project?.id).filter(Boolean))].sort();
    const gone = Object.keys(observed).filter((id) => !containers.has(id) && Math.max(...Object.values(observed[id])) < at);
    for (const id of gone) delete observed[id];
    if (gone.length || state.value.dockerSince !== undefined || dockerProjects.join("\n") !== (state.value.dockerProjects ?? []).join("\n")) {
      delete state.value.dockerSince;
      state.value.dockerProjects = dockerProjects;
      state.save();
    }

    return { blocked: new Set(), report: async () => {
      await notice("docker", false, undefined, { title: "Docker is back", text: "Docker is answering again.", colour: "green" });
      for (const key of Object.keys(active)) {
        if (key.startsWith("container:") && !containers.has(key.slice(10))) await notice(key, false);
      }
      const ids = [...containers].filter(([id, { status, detail }]) =>
        status === "restarting" || status === "dead" || /^Exited \(-?[1-9]\d*\)/.test(detail) || active[`container:${id}`]).map(([id]) => id);
      if (!ids.length) return;
      const states = await docker({ args: [...STATE, ...ids] });
      if (!states) return;
      const ended = states.some(([, status, code, , finished]) => ["exited", "dead"].includes(status) && Number(code) && Date.parse(finished) <= at - 5_000);
      const events = ended ? await docker({ args: ["events", "--since", "1", "--until", new Date(at).toISOString(), "--format", EVENTS] }) : [];
      const historyStarts = Math.min(...(events ?? []).map(([time]) => Number(time) / 1e6));
      for (const [id, status, code, oom, finished, started, error] of states) {
        const key = `container:${id}`;
        const { name, project } = containers.get(id);
        const finish = Date.parse(finished);
        if (status === "running" && at - Date.parse(started) < 60_000) continue;
        let failed = status === "restarting";
        if (["exited", "dead"].includes(status)) {
          const saw = (action) => events?.some(([time, what, actor]) => actor === id && what === action && Number(time) / 1e6 >= finish);
          const known = observed[id];
          if (saw("stop") || known?.stop >= finish || known?.kill >= Date.parse(started)) failed = false;
          else if (oom === "true" || error) failed = true;
          else if (Number(code) && !["130", "137", "143"].includes(code)) {
            const recorded = known?.die >= finish;
            if (finish > at - 5_000 || (!recorded && (historyStarts >= finish || !saw("die")))) continue;
            failed = true;
          }
        }
        await notice(key, failed, project, { title: "Could not start", text: status === "restarting" ? `${name} keeps restarting.` : `${name} stopped with exit code ${code}.`, colour: "red" });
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

  async function stop() {
    stopped = true;
    await listening?.();
  }

  return { checkDocker, disk, stop };
}
