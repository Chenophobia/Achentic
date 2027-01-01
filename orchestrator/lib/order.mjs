import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { isJudged, lineValue, said, ticketNumber, unquoted } from "../../sensors/lib/tickets.mjs";
import { kept, refsKept } from "./kept.mjs";
import { quietGit, readJson, readText } from "./proc.mjs";
import { lockHeld } from "./state.mjs";
import { openWaits } from "./waits.mjs";
import { locked, writeJson } from "./workers.mjs";

const NAME = /^(?!\.+$)[\w.-]+$/;

const queueFile = (root) => join(root, "workers", "queue.json");
const statesOf = (root, app) => readJson(join(root, app, "state.json"))?.tickets ?? {};

export const isBreaking = (text) => {
  const all = said(text, "Breaking");
  return all.length > 0 && all.every((value) => value === "yes");
};
export const epicOf = (text) => lineValue(unquoted(text), "Epic")?.match(/^[A-Za-z0-9][\w-]*/)?.[0];

export const orderStamp = (root) => statSync(queueFile(root), { throwIfNoEntry: false })?.mtimeMs;

export function readOrder(root) {
  const { up = [], paused = [] } = kept(queueFile(root), JSON.parse) ?? {};
  return { up: [...up], paused: [...paused] };
}

function change(root, work) {
  locked(root, () => {
    const order = readOrder(root);
    work(order);
    writeJson(queueFile(root), order);
  });
}

function filedTimes(repo) {
  return refsKept(repo, "filed", () => {
    const times = new Map();
    let at;
    for (const line of (quietGit(repo, "log", "--diff-filter=A", "--format=%ct", "--name-only", "--", "tickets/ready") ?? "").split("\n")) {
      if (/^\d+$/.test(line)) at = Number(line);
      else if (line !== "") times.set(basename(line, ".md"), at);
    }
    return times;
  });
}

export function candidates(repo, app, states) {
  const dir = join(repo, "tickets/ready");
  if (!existsSync(dir)) return [];
  const filed = filedTimes(repo);
  const found = readdirSync(dir)
    .filter((name) => ticketNumber(name) !== undefined)
    .map((name) => basename(name, ".md"))
    .filter((id) => states[id]?.status !== "rejected" && !isJudged(repo, id))
    .sort((a, b) => ticketNumber(a) - ticketNumber(b))
    .map((id) => {
      const text = readText(join(dir, `${id}.md`)) ?? "";
      return { id, key: `${app}/${id}`, number: ticketNumber(id), filedAt: filed.get(id) ?? Number.MAX_SAFE_INTEGER, breaking: isBreaking(text), front: states[id]?.front === true, epic: epicOf(text), needs: openWaits(repo, text), text };
    });
  const needed = new Set(found.flatMap(({ id, needs }) => needs.filter((on) => on !== id)));
  return found.map((one) => ({ ...one, waitedFor: needed.has(one.id) }));
}

export const rankOf = (one, up) => (one.front ? -1 : one.breaking ? 0 : up.includes(one.key) ? 1 : 2);

function placeOf(one, up) {
  return [rankOf(one, up), up.includes(one.key) ? up.indexOf(one.key) : up.length, one.waitedFor ? 0 : 1, one.filedAt, one.number];
}

export function inOrder(list, up) {
  return list.toSorted((a, b) => {
    const [first, second] = [placeOf(a, up), placeOf(b, up)];
    const at = first.findIndex((value, index) => value !== second[index]);
    return at === -1 ? 0 : first[at] - second[at];
  });
}

export function pausedBy(root, app, id, epic) {
  const { paused } = readOrder(root);
  return ["all", app, `${app}/${id}`, ...(epic ? [`${app}/${epic}`] : [])].find((name) => paused.includes(name));
}

export function pauseReason(name, app, id) {
  if (name === "all") return "Paused: all projects are paused";
  if (name === app) return "Paused: this project is paused";
  if (name === `${app}/${id}`) return "Paused: this ticket is paused";
  return `Paused: its epic ${name.slice(app.length + 1)} is paused`;
}

export function releaseGoing(dir) {
  if (lockHeld(join(dir, "release"))) return true;
  const root = dirname(dir);
  return readdirSync(root).some((name) => {
    const repo = lockHeld(join(root, name, "release")) ? readText(join(root, name, "repo"))?.trim() : undefined;
    return repo !== undefined && existsSync(join(repo, "setup/bin/update-running-copy.sh"));
  });
}

export function heldReason(dir, id, epic) {
  const app = basename(dir);
  const pausedAs = pausedBy(dirname(dir), app, id, epic);
  if (pausedAs !== undefined) return pauseReason(pausedAs, app, id);
  return releaseGoing(dir) ? "A release goes out first" : undefined;
}

function repoOf(root, app) {
  const repo = NAME.test(app) ? readText(join(root, app, "repo"))?.trim() : undefined;
  if (repo && existsSync(repo)) return repo;
  throw new Error(`There is no project called ${app}.`);
}

function check(root, name) {
  if (name === "all") return;
  const [app, what, ...more] = String(name).split("/");
  const repo = repoOf(root, app);
  if (what === undefined) return;
  const known = candidates(repo, app, statesOf(root, app)).some((one) => one.id === what || one.epic === what);
  if (more.length === 0 && (known || existsSync(join(repo, "tickets/epics", `${what}.md`)))) return;
  throw new Error(`There is no ticket or epic called ${what} in ${app}.`);
}

function named(names) {
  if (!Array.isArray(names) || names.length === 0 || !names.every((name) => typeof name === "string")) throw new Error("Say what: all, a project, project/ticket or project/epic.");
  return names;
}

const projects = (root) => readdirSync(root).filter((name) => existsSync(join(root, name, "repo")));

export function pause(root, names) {
  for (const name of named(names)) check(root, name);
  change(root, (order) => {
    order.paused = [...new Set([...order.paused, ...names])];
  });
}

export function resume(root, names) {
  const { paused } = readOrder(root);
  for (const name of named(names)) {
    if (paused.includes(name)) continue;
    check(root, name);
    const [app, what] = name.split("/");
    if (what === undefined) continue;
    const epic = candidates(repoOf(root, app), app, statesOf(root, app)).find((one) => one.id === what)?.epic;
    const wider = pausedBy(root, app, what, epic);
    if (wider && !names.some((other) => ["all", app, wider].includes(other))) throw new Error(`${name} cannot be resumed alone. ${pauseReason(wider, app, what)}, so resume ${wider} first.`);
  }
  change(root, (order) => {
    const oneOfAll = order.paused.includes("all") && names.some((name) => !name.includes("/"));
    const held = oneOfAll ? [...new Set([...order.paused, ...projects(root)])].filter((name) => name !== "all") : order.paused;
    order.paused = names.includes("all") ? [] : held.filter((name) => !names.includes(name));
  });
}

export function moveUp(root, app, id, { both = false } = {}) {
  const repo = repoOf(root, app);
  const states = statesOf(root, app);
  const open = new Map(candidates(repo, app, states).map((one) => [one.id, one]));
  const waiting = (one) => open.has(one) && (states[one] === undefined || states[one].status === "resume");
  if (!waiting(id)) throw new Error(`${id} is not waiting in ${app}, so it cannot be moved up.`);
  const { needs } = open.get(id);
  if (needs.length > 0 && !both) throw new Error(`${id} needs ${needs.join(" and ")} first, so it cannot move up alone. Move both up.`);
  const chain = [];
  const seen = new Set();
  const visit = (one) => {
    if (seen.has(one)) return;
    seen.add(one);
    for (const need of open.get(one)?.needs ?? []) visit(need);
    if (waiting(one)) chain.push(one);
  };
  visit(id);
  const keys = chain.map((one) => `${app}/${one}`);
  change(root, (order) => {
    order.up = [...keys, ...order.up.filter((key) => !keys.includes(key))];
  });
  return chain;
}
