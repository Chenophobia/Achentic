import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { kept } from "./kept.mjs";
import { MAX_TOTAL, fit, nextTotal } from "./shares.mjs";
import { alive, lockAt, runHolds } from "./state.mjs";

export { MAX_TOTAL };
const LOCK_WAIT_MS = 10_000;
const HELPER_WAITS_MS = 2 * 60_000;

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
  const { total, projects = {}, unit, notice } = readJson(limitsFile(root), {});
  return { total, projects, ...(unit !== undefined && { unit }), ...(notice !== undefined && { notice }) };
}

const saveLimits = (root, limits) => writeJson(limitsFile(root), limits);

const wishesOf = (limits, apps) => Object.fromEntries(apps.map(({ name, dir }) => [name, limits.projects[name] ?? defaultCap(dir)]));
const lasting = (wishes, shares) => Object.fromEntries(Object.entries(shares).map(([name, share]) => [name, share || Math.min(wishes[name], 1)]));
const sumOf = (shares) => Object.values(shares).reduce((sum, share) => sum + share, 0);

function changed(limits, apps, name, value, from) {
  if (limits.total === undefined && from === undefined) return { ...limits.projects, [name]: value };
  const wishes = apps.length > 0 ? wishesOf(limits, apps) : { ...limits.projects };
  wishes[name] ??= 0;
  const shares = fit(wishes, limits.total);
  const next = { ...shares };
  if (from === undefined) next[name] = value;
  else {
    if (!(shares[from] > 0) || from === name) throw new Error("That project has no agent to give up.");
    next[from] -= 1;
    next[name] += 1;
  }
  const over = limits.total !== undefined && sumOf(next) > limits.total && next[name] > shares[name];
  if (over) throw new Error(`Only ${limits.total} agents can be given out, and the projects would have ${sumOf(next)}. Say which project gives one up.`);
  const waiting = new Set(Object.keys(wishes).filter((project) => project !== name && project !== from && wishes[project] > 0 && shares[project] === 0));
  const saved = ([project, share]) => [project, waiting.has(project) ? 1 : share * (waiting.size > 0 ? 2 : 1)];
  return Object.fromEntries(Object.entries(next).map(saved));
}

export function setLimit(root, name, value, { apps = [], from } = {}) {
  if (from === undefined && (!Number.isInteger(value) || value < 0 || value > MAX_TOTAL)) {
    throw new Error(`${name === "total" ? "The total" : "A project's cap"} must be a whole number from 0 to ${MAX_TOTAL}.`);
  }
  locked(root, () => {
    const limits = readLimits(root);
    if (name === "total") limits.total = value;
    else limits.projects = changed(limits, apps, name, value, from);
    saveLimits(root, limits);
  });
}

export function noticeSeen(root) {
  locked(root, () => saveLimits(root, { ...readLimits(root), notice: undefined }));
}

function inAgents(limits, apps) {
  const wishes = wishesOf(limits, apps);
  const total = limits.total ?? Math.max(1, Math.min(MAX_TOTAL, sumOf(wishes)));
  if (total === 0) return limits;
  const projects = lasting(wishes, fit(wishes, total));
  const moved = apps.filter(({ name }) => limits.projects[name] !== undefined && projects[name] !== limits.projects[name]);
  const words = moved.map(({ name, title }) => `${title ?? name} ${limits.projects[name]} → ${fit(wishes, total)[name]}`);
  const notice = words.length > 0 ? `Project numbers now count agents and fit the total of ${total}: ${words.join(", ")}.` : limits.notice;
  return { total, projects, unit: "agents", notice };
}

export function steer(root, apps, memo, { reading, minFreeGb, now = Date.now() }) {
  if (apps.length === 0) return memo;
  return locked(root, () => {
    const before = readLimits(root);
    const limits = before.unit === "agents" ? before : inAgents(before, apps);
    let step = { memo, total: limits.total };
    if (limits.total > 0) {
      const ledger = readLedger(root);
      const refused = now - ledger.refused < HELPER_WAITS_MS;
      const waiting = refused || wanting(ledger, limits, "start").length + wanting(ledger, limits, "step").length > 0;
      step = nextTotal(memo, { total: limits.total, waiting, reading, minFreeGb, now });
    }
    if (limits !== before || step.total !== limits.total) saveLimits(root, { ...limits, total: step.total });
    return step.memo;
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
  const { claims = {}, served = {}, seq = 0, refused } = readJson(ledgerFile(root), {});
  return { claims: Object.fromEntries(Object.entries(claims).filter(([, claim]) => living(claims, claim))), served, seq, refused };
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

const agentsOf = (ledger, app) => entries(ledger, "agent", "helper").filter(([, claim]) => claim.app === app);
const unstaffed = (ledger, { app, ticket }) => !entries(ledger, "agent").some(([, claim]) => claim.app === app && claim.ticket === ticket);
const inUse = (ledger, app) => agentsOf(ledger, app).length + entries(ledger, "ticket").filter(([, claim]) => claim.app === app && unstaffed(ledger, claim)).length;

function hasOwn(ledger, limits, app) {
  const share = fit(limits.projects, limits.total)[app];
  return share === undefined || inUse(ledger, app) < Math.max(share, 1);
}

const ownerWaits = (ledger, limits, app) => wanting(ledger, limits, "start").some(([, claim]) => claim.app !== app && hasOwn(ledger, limits, claim.app));
const mayBorrow = (ledger, limits, app) => hasOwn(ledger, limits, app) || !ownerWaits(ledger, limits, app);
const readySteps = (ledger, limits) => wanting(ledger, limits, "step").filter(([, claim]) => unstaffed(ledger, claim) || mayBorrow(ledger, limits, claim.app));

export function admit(root, { app, ticket, pid, rank, cap = 1 }) {
  return change(root, (ledger, limits) => {
    const { total } = limits;
    if (total !== undefined && limits.projects[app] === undefined) {
      limits.projects[app] = cap;
      saveLimits(root, limits);
    }
    const wanted = startKey(app, ticket);
    queued(ledger, wanted, { kind: "start", app, ticket, pid });
    ledger.claims[wanted].rank = rank;
    if (total !== undefined) {
      const held = wanting(ledger, limits, "ticket").filter(([, claim]) => unstaffed(ledger, claim));
      const holds = new Set(held.map(([id]) => id));
      const extra = readySteps(ledger, limits).filter(([, claim]) => !holds.has(ticketKey(claim.app, claim.ticket)));
      const free = total - atWork(ledger) - held.length - extra.length;
      const order = inTurn(ledger, limits, "start");
      const owners = order.filter((id) => hasOwn(ledger, limits, ledger.claims[id].app));
      const turn = [...owners, ...order.filter((id) => !owners.includes(id))].indexOf(wanted);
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
    if (paused(limits, app)) return false;
    if (total !== undefined) {
      const first = unstaffed(ledger, { app, ticket });
      if (!first && !mayBorrow(ledger, limits, app)) return false;
      const ready = new Set(readySteps(ledger, limits).map(([id]) => id));
      if (inTurn(ledger, limits, "step").filter((id) => ready.has(id)).indexOf(wanted) >= total - atWork(ledger)) return false;
    }
    delete ledger.claims[wanted];
    queued(ledger, id, { kind: "agent", app, ticket, pid, lens });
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
    if (total !== undefined && (atWork(ledger) + readySteps(ledger, limits).length >= total || !mayBorrow(ledger, limits, owner.app))) {
      ledger.refused = Date.now();
      return { granted: false, total };
    }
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
  const ledger = readLedger(root);
  const wishes = wishesOf(limits, apps);
  const shares = fit({ ...limits.projects, ...wishes }, limits.total);
  const projects = apps.map(({ name }) => ({ name, cap: shares[name], set: limits.projects[name] !== undefined, paused: paused(limits, name), working: agentsOf(ledger, name).length }));
  const given = projects.reduce((sum, project) => sum + project.cap, 0);
  const total = { value: limits.total ?? Math.min(MAX_TOTAL, given), set: limits.total !== undefined, busy: atWork(ledger), given };
  return { total, projects, notice: limits.notice };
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
