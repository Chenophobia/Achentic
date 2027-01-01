import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { kept } from "./kept.mjs";
import { alive, lockAt, runHolds } from "./state.mjs";

export const MAX_CAP = 20;
export const MAX_TOTAL = 100;
const LOCK_WAIT_MS = 10_000;

const dirOf = (root) => join(root, "workers");
const limitsFile = (root) => join(dirOf(root), "limits.json");
const ledgerFile = (root) => join(dirOf(root), "seats.json");

const readJson = (file, fallback) => kept(file, JSON.parse) ?? fallback;

export function writeJson(file, data) {
  writeFileSync(`${file}.tmp`, `${JSON.stringify(data, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

export function locked(root, work) {
  mkdirSync(dirOf(root), { recursive: true });
  const lock = lockAt(join(dirOf(root), "lock"));
  for (const end = Date.now() + LOCK_WAIT_MS; !lock.take(); ) {
    if (Date.now() > end) throw new Error("the worker ledger stayed locked");
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
  }
  try {
    return work();
  } finally {
    lock.release();
  }
}

export function readLimits(root) {
  const { total, projects = {} } = readJson(limitsFile(root), {});
  return { total, projects };
}

export function setLimit(root, name, value) {
  const highest = name === "total" ? MAX_TOTAL : MAX_CAP;
  if (!Number.isInteger(value) || value < 0 || value > highest) {
    const what = name === "total" ? "The total" : "A project's cap";
    throw new Error(`${what} must be a whole number from 0 to ${highest}.`);
  }
  locked(root, () => {
    const limits = readLimits(root);
    if (name === "total") limits.total = value;
    else limits.projects[name] = value;
    writeJson(limitsFile(root), limits);
  });
}

export const capOf = (limits, app, fallback) => limits.projects[app] ?? fallback;

export const isSet = (root, app) => {
  const { total, projects } = readLimits(root);
  return total !== undefined || projects[app] !== undefined;
};

function living(claims, claim) {
  if (claim.kind === "helper") return claims[claim.parent] !== undefined && living(claims, claims[claim.parent]);
  return alive(claim.pid) || runningGroups(claim).length > 0;
}

const runningGroups = (claim) => (claim.groups ?? []).filter((group) => alive(-group));

function joined(claim, group) {
  if (claim !== undefined) claim.groups = [...runningGroups(claim), group];
}

function readLedger(root) {
  const { claims = {}, served = {}, seq = 0 } = readJson(ledgerFile(root), {});
  return { claims: Object.fromEntries(Object.entries(claims).filter(([, claim]) => living(claims, claim))), served, seq };
}

function change(root, work) {
  return locked(root, () => {
    const ledger = readLedger(root);
    const result = work(ledger, readLimits(root));
    writeJson(ledgerFile(root), ledger);
    return result;
  });
}

const entries = (ledger, ...kinds) => Object.entries(ledger.claims).filter(([, claim]) => kinds.includes(claim.kind));
const atWork = (ledger) => entries(ledger, "agent", "helper").length;
const paused = (limits, app) => limits.projects[app] === 0;
const wanting = (ledger, limits, kind) => entries(ledger, kind).filter(([, claim]) => !paused(limits, claim.app));

export function busyWorkers(root) {
  return atWork(readLedger(root));
}

export function ticketSeats(root, app) {
  return entries(readLedger(root), "agent", "step")
    .filter(([, claim]) => claim.app === app)
    .map(([, { ticket, lens, kind }]) => ({ ticket, lens, waiting: kind === "step" }));
}

function inTurn(ledger, limits, kind) {
  const place = {};
  return wanting(ledger, limits, kind)
    .sort(([, a], [, b]) => a.order - b.order)
    .map(([id, claim]) => ({ id, rank: claim.rank ?? 2, served: ledger.served[claim.app] ?? 0, order: claim.order, round: (place[claim.app] = (place[claim.app] ?? 0) + 1) }))
    .sort((a, b) => a.rank - b.rank || a.round - b.round || a.served - b.served || a.order - b.order)
    .map(({ id }) => id);
}

function queued(ledger, id, claim) {
  ledger.claims[id] ??= { ...claim, order: (ledger.seq += 1) };
}

function served(ledger, app) {
  ledger.served[app] = ledger.seq += 1;
}

const ticketKey = (app, ticket) => `ticket:${app}:${ticket}`;
const startKey = (app, ticket) => `start:${app}:${ticket}`;

export function admit(root, { app, ticket, pid, rank }) {
  return change(root, (ledger, limits) => {
    const { total } = limits;
    const wanted = startKey(app, ticket);
    queued(ledger, wanted, { kind: "start", app, ticket, pid });
    ledger.claims[wanted].rank = rank;
    if (total !== undefined) {
      const starting = wanting(ledger, limits, "ticket").filter(([, claim]) => !claim.began).length;
      const free = total - atWork(ledger) - wanting(ledger, limits, "step").length - starting;
      const turn = inTurn(ledger, limits, "start").indexOf(wanted);
      if (turn >= free) return false;
    }
    delete ledger.claims[wanted];
    queued(ledger, ticketKey(app, ticket), { kind: "ticket", app, ticket, pid });
    served(ledger, app);
    return true;
  });
}

export function dropStarts(root, app) {
  change(root, (ledger) => {
    for (const [id, claim] of entries(ledger, "start")) if (claim.app === app) delete ledger.claims[id];
  });
}

const overlaps = (from, size, other, otherSize) => from < other + otherSize && other < from + size;

function freePort(ledger, own, from, size, step) {
  const taken = entries(ledger, "ticket", "run").filter(([id, claim]) => id !== own && claim.port !== undefined);
  let port = from;
  while (taken.some(([, claim]) => overlaps(port, size, claim.port, claim.size))) port += step;
  return port;
}

export function reservePort(root, { app, pid, wanted }) {
  return change(root, (ledger) => {
    const id = `run:${pid}`;
    const port = freePort(ledger, id, wanted, 1, 1);
    ledger.claims[id] = { kind: "run", app, pid, port, size: 1 };
    return port;
  });
}

export function portFor(root, { app, ticket, pid, base, size }) {
  return change(root, (ledger) => {
    const id = ticketKey(app, ticket);
    queued(ledger, id, { kind: "ticket", app, ticket, pid });
    const port = freePort(ledger, id, base, size, size);
    Object.assign(ledger.claims[id], { pid, port, size });
    return port;
  });
}

export function endTicket(root, app, ticket) {
  change(root, (ledger) => {
    delete ledger.claims[ticketKey(app, ticket)];
  });
}

export function takeWorker(root, id, { app, ticket, pid, lens }) {
  return change(root, (ledger, limits) => {
    const { total } = limits;
    const wanted = `step:${id}`;
    queued(ledger, wanted, { kind: "step", app, ticket, pid, lens });
    if (paused(limits, app) || (total !== undefined && inTurn(ledger, limits, "step").indexOf(wanted) >= total - atWork(ledger))) return false;
    delete ledger.claims[wanted];
    queued(ledger, id, { kind: "agent", app, ticket, pid, lens });
    const under = ledger.claims[ticketKey(app, ticket)];
    if (under !== undefined) under.began = true;
    served(ledger, app);
    return true;
  });
}

export function dropStep(root, id) {
  freeWorker(root, `step:${id}`);
}

export function workerStarted(root, id, group) {
  change(root, (ledger) => {
    const worker = ledger.claims[id];
    if (worker === undefined) return;
    joined(worker, group);
    joined(ledger.claims[ticketKey(worker.app, worker.ticket)], group);
  });
}

export function programStarted(root, app, ticket, group) {
  change(root, (ledger) => joined(ledger.claims[ticketKey(app, ticket)], group));
}

export function freeWorker(root, id) {
  change(root, (ledger) => {
    delete ledger.claims[id];
  });
}

export function takeHelper(root, parent, call) {
  return change(root, (ledger, limits) => {
    const { total } = limits;
    const owner = ledger.claims[parent];
    if (owner === undefined) return { granted: false, total };
    if (paused(limits, owner.app)) return { granted: false, total, paused: true };
    if (total !== undefined && atWork(ledger) + wanting(ledger, limits, "step").length >= total) return { granted: false, total };
    queued(ledger, `helper:${parent}:${call}`, { kind: "helper", app: owner.app, parent, call });
    return { granted: true, total };
  });
}

export function helperLaunched(root, parent, call, agent) {
  change(root, (ledger) => {
    const claim = ledger.claims[`helper:${parent}:${call}`];
    if (claim !== undefined) claim.agent = agent;
  });
}

export function freeHelper(root, parent, { call, agent }) {
  change(root, (ledger) => {
    for (const [id, claim] of entries(ledger, "helper")) {
      if (claim.parent === parent && ((call !== undefined && claim.call === call) || (agent !== undefined && claim.agent === agent))) delete ledger.claims[id];
    }
  });
}

export function ticketsUnderWay(dir) {
  if (!runHolds(dir)) return 0;
  return Object.values(readJson(join(dir, "state.json"), {}).working ?? {}).filter((mark) => mark.decision === undefined).length;
}

export function defaultCap(dir, env = process.env) {
  const value = Number(readJson(join(dir, "orchestrator.json"), {}).parallel ?? env.ACHENTIC_PARALLEL);
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}

export function workerBoard(root, apps) {
  const limits = readLimits(root);
  const projects = apps.map(({ name, dir }) => ({ name, cap: capOf(limits, name, defaultCap(dir)), set: limits.projects[name] !== undefined, underWay: ticketsUnderWay(dir) }));
  const total = limits.total ?? Math.min(MAX_TOTAL, projects.reduce((sum, project) => sum + project.cap, 0));
  return { total: { value: total, set: limits.total !== undefined, busy: busyWorkers(root) }, projects, highest: { total: MAX_TOTAL, cap: MAX_CAP } };
}

export const FREE_TO_START = "Waiting for a free place";
export const USAGE_LIMIT = "Waiting for the account's usage limit";
export const turnWait = (ahead) => `Waiting for its turn to merge, behind ${ahead}`;

export function holding({ total, cap, busy, underWay, disk, usageLimit, dailyLimit }) {
  if (total === 0) return "Paused: the total is 0";
  if (cap === 0) return "Paused: this project's cap is 0";
  if (disk !== undefined) return disk;
  if (usageLimit) return USAGE_LIMIT;
  if (dailyLimit !== undefined) return `Waiting for tomorrow: the daily limit of ${dailyLimit} tickets is reached`;
  if (underWay >= cap) return `Waiting: its project's cap is ${cap} at once`;
  if (total !== undefined && busy >= total) return `Waiting: the total of ${total} workers is used up`;
  return FREE_TO_START;
}
