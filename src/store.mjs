import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readJson, writeJson } from "./files.mjs";
import { numberHistory } from "./numbers.mjs";

export function openStore(home) {
  const folder = join(home, "requests");
  const files = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(".json")) : [];
  const requests = new Map(files.map((name) => readJson(join(folder, name))).map((one) => [one.id, one]));
  const side = (name, fallback) => {
    const file = join(home, `${name}.json`);
    const value = { ...fallback, ...readJson(file, fallback) };
    return { value, save: () => writeJson(file, value) };
  };
  const projects = side("projects", {});
  const features = side("features", {});
  const machines = side("private/machines", {});
  const settings = side("settings", { paused: false, pausedProjects: [], pausedComputers: [], projectWorkers: {}, projectLimits: {}, computerWorkers: {}, computerFloors: {} });
  const releases = side("releases", {});
  const discord = side("private/discord-deliveries", {});
  const addresses = side("private/feedback-addresses", {});
  const watch = side("watch", {});

  function save(request) {
    requests.set(request.id, request);
    writeJson(join(folder, `${request.id}.json`), request);
    return request;
  }

  function step(request, entry) {
    request.steps ??= [];
    request.steps.push({ at: Date.now(), ...entry });
    return save(request);
  }

  function nextId(project) {
    const used = [...requests.values()].filter((one) => one.project === project.id).map((one) => Number(one.id.split("-").at(-1)) || 0);
    return `${project.key}-${Math.max(project.from ?? 0, ...used) + 1}`;
  }

  return { requests, projects, features, machines, settings, releases, discord, addresses, watch, numbers: numberHistory(home), save, step, nextId, all: () => [...requests.values()] };
}
