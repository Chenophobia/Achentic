import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { freeOf } from "./disk.mjs";
import { readJson, repoTitle } from "./proc.mjs";
import { alive } from "./state.mjs";

export const SETTINGS_FILE = "development.json";
export const STATE_FILE = "development-state.json";
export const checkoutsOf = (dir) => join(dir, "development");

const START_WITHIN_MINUTES = 10;

export function developmentSettings(dir) {
  const file = join(dir, SETTINGS_FILE);
  if (!existsSync(file)) return undefined;
  const found = readJson(file);
  const complete = typeof found?.command === "string" && Number.isInteger(found.port) && typeof found.data === "string" && Array.isArray(found.production ?? []);
  if (!complete) return { problem: `${file} needs a "command", a "port" and a "data" folder, and "production" is a list of folders` };
  return {
    command: found.command,
    port: found.port,
    url: found.url ? String(found.url) : `http://127.0.0.1:${found.port}`,
    data: found.data,
    production: (found.production ?? []).map(String),
    minutes: found.startWithinMinutes > 0 ? found.startWithinMinutes : START_WITHIN_MINUTES,
  };
}

function settled(path) {
  let at = resolve(path);
  const missing = [];
  while (!existsSync(at)) {
    missing.unshift(basename(at));
    at = dirname(at);
  }
  return join(realpathSync.native(at), ...missing);
}

function inside(folder, path) {
  const way = relative(folder, path);
  return way !== ".." && !way.startsWith("../") && !isAbsolute(way);
}

export function refusal(settings, dir) {
  if (![settings.data, ...settings.production].every(isAbsolute)) return `the "data" and "production" folders must be full paths`;
  const data = settled(settings.data);
  const held = settings.production.find((folder) => {
    const other = settled(folder);
    return inside(other, data) || inside(data, other);
  });
  if (held !== undefined) return `the data folder ${settings.data} is, holds or lies inside the production data folder ${held}`;
  if (inside(settled(checkoutsOf(dir)), data)) return `the data folder ${settings.data} lies inside the checkouts, which every update removes`;
  return undefined;
}

export async function answers(url, waitMs = 10_000) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(waitMs) })).status < 500;
  } catch {
    return false;
  }
}

export function developmentStatus(dir) {
  const settings = developmentSettings(dir);
  if (settings === undefined) return undefined;
  const now = readJson(join(dir, STATE_FILE)) ?? {};
  const kept = now.keeper !== undefined && alive(now.keeper);
  return {
    url: settings.url,
    up: kept && now.up === true,
    commit: now.commit,
    ticket: now.ticket,
    note: settings.problem ?? (kept ? now.note : "the program that keeps development copies is not running"),
  };
}

export function statusLines(home) {
  if (!existsSync(home)) return [];
  return readdirSync(home).flatMap((name) => {
    const dir = join(home, name);
    const status = developmentStatus(dir);
    if (status === undefined) return [];
    const repo = join(dir, "repo");
    const title = existsSync(repo) ? repoTitle(readFileSync(repo, "utf8").trim(), name) : name;
    const at = status.commit ? `at ${status.commit.slice(0, 7)}${status.ticket ? ` (${status.ticket})` : ""}` : "no commit yet";
    return [`${title}: ${status.up ? "up" : "down"}, ${at}, ${status.url}, ${freeOf(dir, {})} GB free${status.note ? `. ${status.note}` : ""}`];
  });
}
