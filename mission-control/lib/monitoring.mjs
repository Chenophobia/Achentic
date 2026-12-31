import { existsSync } from "node:fs";
import { join } from "node:path";
import { kept } from "../../orchestrator/lib/kept.mjs";
import { json, logLines, tickets } from "./data.mjs";

const TIMEOUT_MS = 5_000;
const BEAT = { 0: "down", 1: "up", 2: "pending", 3: "maintenance" };
const WINDOWS = { week: 168, month: 720 };
const LIVE_TITLE = /^Live check failing: (.+)$/;
const ERROR_TITLE = /^Live error: (.+)$/;
const remembered = new Map();

async function answer(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${new URL(url).pathname} answered ${response.status}`);
  return response;
}

function trimmed(url) {
  return String(url).replace(/\/+$/, "");
}

export function settings(app) {
  const file = join(app.dir, "monitoring.json");
  if (!existsSync(file)) return { file, found: false };
  try {
    const data = kept(file, JSON.parse);
    return { file, found: true, uptime: data.uptime, errors: data.errors };
  } catch {
    return { file, found: true, broken: true };
  }
}

function kumaTime(text) {
  if (!text) return undefined;
  const iso = /[zZ]$|[+-]\d\d:?\d\d$/.test(text) ? text : `${String(text).replace(" ", "T")}Z`;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? undefined : new Date(ms).toISOString();
}

async function badge(base, id, hours) {
  try {
    const svg = await (await answer(`${base}/api/badge/${id}/uptime/${hours}`)).text();
    const found = svg.match(/<title>[^<]*?(\d+(?:\.\d+)?)%<\/title>/)?.[1];
    return found === undefined ? undefined : Number(found) / 100;
  } catch {
    return undefined;
  }
}

function monitorState(beats) {
  const history = beats.map((beat) => ({ at: kumaTime(beat.time), status: BEAT[beat.status] ?? "unknown", ping: typeof beat.ping === "number" ? beat.ping : undefined }));
  const last = history.at(-1);
  const turn = history.findLastIndex((beat) => beat.status !== last?.status);
  return { history, status: last?.status ?? "unknown", checkedAt: last?.at, since: turn === -1 ? undefined : history[turn + 1].at, sameSince: turn === -1 ? history[0]?.at : undefined };
}

async function uptime(config) {
  if (!config?.url || !config?.statusPage) return { state: "unset" };
  const base = trimmed(config.url);
  const slug = encodeURIComponent(String(config.statusPage).toLowerCase());
  try {
    const [page, beats] = await Promise.all([answer(`${base}/api/status-page/${slug}`), answer(`${base}/api/status-page/heartbeat/${slug}`)].map(async (pending) => (await pending).json()));
    const monitors = (page.publicGroupList ?? []).flatMap((group) => group.monitorList ?? []);
    const list = await Promise.all(monitors.map(async (monitor) => ({
      id: monitor.id,
      name: monitor.name,
      ...monitorState(beats.heartbeatList?.[monitor.id] ?? []),
      uptime: { day: beats.uptimeList?.[`${monitor.id}_24`], week: await badge(base, monitor.id, WINDOWS.week), month: await badge(base, monitor.id, WINDOWS.month) },
    })));
    return { state: "ok", link: `${base}/status/${slug}`, monitors: list };
  } catch (error) {
    return { state: "unreachable", message: error.name === "TimeoutError" ? "no answer within 5 seconds" : error.message };
  }
}

async function errorIssues(config, token) {
  if (!config?.url || !config?.org || !config?.project) return { state: "unset" };
  if (!token) return { state: "no-token" };
  const base = trimmed(config.url);
  const org = encodeURIComponent(config.org);
  try {
    const list = await (await answer(`${base}/api/0/projects/${org}/${encodeURIComponent(config.project)}/issues/?limit=100`, { Authorization: `Bearer ${token}` })).json();
    const issues = (Array.isArray(list) ? list : []).map((issue) => ({
      id: String(issue.id),
      shortId: issue.shortId,
      title: issue.title,
      where: issue.culprit || undefined,
      level: issue.level,
      status: issue.status,
      count: Number(issue.count),
      firstSeen: issue.firstSeen,
      lastSeen: issue.lastSeen,
      link: `${base}/${org}/issues/${encodeURIComponent(issue.id)}`,
    }));
    return { state: "ok", issues };
  } catch (error) {
    return { state: "unreachable", message: error.name === "TimeoutError" ? "no answer within 5 seconds" : error.message };
  }
}

function lastRun(lines, pattern) {
  const found = lines.findLast((line) => pattern.test(line.text));
  return found ? { at: found.at, result: found.text.match(pattern)[1] } : undefined;
}

function brief(item) {
  return { id: item.id, title: item.title, status: item.status, phase: item.phase };
}

function open(bug) {
  return bug.status === "unresolved" || bug.tickets.some((item) => !["merged", "done", "rejected"].includes(item.status));
}

function errorBugs(found, memory, list) {
  const byId = Object.fromEntries(list.map((item) => [item.id, item]));
  const linked = (issueId, title) => {
    const ids = new Set(list.filter((item) => ERROR_TITLE.exec(item.title)?.[1] === title).map((item) => item.id));
    if (memory.seen?.[issueId]?.ticket) ids.add(memory.seen[issueId].ticket);
    return [...ids].filter((id) => byId[id]).map((id) => brief(byId[id]));
  };
  const tracked = found.state === "ok" ? found.issues : [];
  const known = new Set(tracked.map((issue) => issue.id));
  const fromTracker = tracked.map((issue) => ({ source: "errors", ...issue, tickets: linked(issue.id, issue.title) }));
  const left = Object.entries(memory.seen ?? {}).filter(([issueId, entry]) => !known.has(issueId) && byId[entry.ticket]).map(([issueId, entry]) => {
    const title = ERROR_TITLE.exec(byId[entry.ticket].title)?.[1] ?? byId[entry.ticket].title;
    return { source: "errors", id: issueId, title, status: entry.resolved ? "resolved" : undefined, firstSeen: entry.since, tickets: linked(issueId, title) };
  });
  return [...fromTracker, ...left];
}

function liveBugs(memory, lines, list) {
  const flows = {};
  for (const item of list) {
    const flow = LIVE_TITLE.exec(item.title)?.[1];
    if (flow) (flows[flow] ??= []).push(item);
  }
  const seen = Object.fromEntries(Object.values(memory.open ?? {}).map((entry) => [entry.ticket, entry]));
  return Object.entries(flows).map(([flow, items]) => {
    const failures = lines.filter((line) => line.text.includes(`sensor: ${flow} failed`));
    const entries = items.map((item) => seen[item.id]).filter(Boolean);
    return {
      source: "live",
      id: flow,
      title: `The ${flow} check fails on the live app`,
      count: failures.length || entries.reduce((total, entry) => total + (entry.seen ?? 0), 0) || undefined,
      firstSeen: failures[0]?.at ?? entries.map((entry) => entry.since).sort()[0],
      lastSeen: failures.at(-1)?.at,
      tickets: items.map(brief),
    };
  });
}

async function gather(app, token) {
  const config = settings(app);
  const lines = logLines(app.dir);
  const list = tickets(app);
  const live = json(join(app.dir, "sensor-verify.json"), undefined);
  const memory = json(join(app.dir, "sensor-errors.json"), { seen: {} });
  const [up, errors] = config.broken ? [{ state: "unset" }, { state: "unset" }] : await Promise.all([uptime(config.uptime), errorIssues(config.errors, token)]);
  const bugs = [...errorBugs(errors, memory, list), ...liveBugs(live ?? {}, lines, list)]
    .map((bug) => ({ ...bug, open: open(bug) }))
    .sort((a, b) => Number(b.open) - Number(a.open) || String(b.lastSeen ?? b.firstSeen ?? "").localeCompare(String(a.lastSeen ?? a.firstSeen ?? "")));
  return {
    app: app.name,
    checkedAt: new Date().toISOString(),
    settings: { file: config.file, found: config.found, broken: config.broken === true },
    uptime: up,
    liveCheck: live === undefined ? { state: "unset" } : { state: "ok", down: live.down === true, streak: live.streak ?? 0, lastRun: lastRun(lines, /sensor: (ok|suspect|known|ticket|capped|deferred|down|locked)$/) },
    errors: { state: errors.state, message: errors.message, lastRun: lastRun(lines, /sensor errors: (\w+)$/) },
    bugs,
  };
}

export function monitoring(app, { token, ttlMs = 30_000 } = {}) {
  const kept = remembered.get(app.dir);
  if (kept && Date.now() - kept.at < ttlMs) return kept.pending;
  const pending = gather(app, token);
  remembered.set(app.dir, { at: Date.now(), pending });
  pending.catch(() => remembered.delete(app.dir));
  return pending;
}
