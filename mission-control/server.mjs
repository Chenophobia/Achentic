#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { createHash, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ACTIONS, request } from "../orchestrator/lib/decisions.mjs";
import { freeOf, minFreeGb, shortage } from "../orchestrator/lib/disk.mjs";
import { ALLOW_LOG, rejectsLog } from "../orchestrator/lib/docs.mjs";
import { runHolds } from "../orchestrator/lib/state.mjs";
import { ASK_EVERY_MS, askFiled, levelFiled } from "../orchestrator/lib/filed.mjs";
import { filedRecord } from "../sensors/lib/tickets.mjs";
import { json, listApps, overviewNow, previewRef, ticket, ticketLog, tickets } from "./lib/data.mjs";
import { createMachines } from "./lib/machines.mjs";
import { monitoring, settings } from "./lib/monitoring.mjs";
import { startPreview, stopPreview } from "./lib/preview.mjs";
import { finished } from "./lib/recent.mjs";
import { createHistory, headcount, sensorKinds } from "./lib/workforce.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const BODY_LIMIT = 20_000;
const REPORT_LIMIT = 400_000;
const MACHINE_NAME = /^[\w.-]{1,60}$/;
const RUN_COMMAND_DEFAULT = "node orchestrator/orchestrator.mjs run --all --repo {repo}";
const JSON_TYPE = "application/json; charset=utf-8";
const VIEW_ONLY = "This copy of mission control only shows. Nothing can be changed here.";
const PUBLIC_FILES = new Map([
  ["/", { file: "index.html", type: "text/html; charset=utf-8" }],
  ["/icon.svg", { file: "icon.svg", type: "image/svg+xml" }],
  ["/icon-180.png", { file: "icon-180.png", type: "image/png" }],
  ["/icon-192.png", { file: "icon-192.png", type: "image/png" }],
]);

function send(res, status, body, type = JSON_TYPE) {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "x-frame-options": "DENY" });
  res.end(type === JSON_TYPE ? JSON.stringify(body) : body);
}

function readBody(req, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    let text = "";
    req.on("data", (chunk) => {
      text += chunk;
      if (text.length > limit) reject(new Error("too large"));
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(text || "{}"));
      } catch {
        reject(new Error("not JSON"));
      }
    });
  });
}

function same(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

function cookie(req, name) {
  const found = String(req.headers.cookie ?? "").split(";").map((part) => part.trim().split("=")).find(([key]) => key === name);
  return found ? decodeURIComponent(found[1] ?? "") : "";
}

function bearer(req) {
  return String(req.headers.authorization ?? "").replace(/^Bearer /, "");
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  return origin === undefined || new URL(origin).host === req.headers.host;
}

function childEnv(config) {
  const env = { ...process.env, ACHENTIC_HOME: config.home };
  delete env.ACHENTIC_BASE;
  delete env.ACHENTIC_GATES;
  return env;
}

function orchestrator(config, app, ...args) {
  return [join(here, "../orchestrator/orchestrator.mjs"), ...args, "--repo", app.repo];
}

function applySoon(config, app) {
  if (existsSync(join(app.dir, "lock"))) return false;
  const child = spawn(process.execPath, orchestrator(config, app, "decide"), { env: childEnv(config), detached: true, stdio: "ignore" });
  child.unref();
  return true;
}

function decide(config, res, app, id, input) {
  const found = tickets(app).find((item) => item.id === id);
  if (found === undefined) return send(res, 404, { error: "No such ticket." });
  const mayReject = found.status === "merging" && input.action === "reject";
  if (found.status !== "review" && found.status !== "blocked" && !mayReject) return send(res, 409, { error: "Only a ticket that is ready to merge or blocked waits for your decision." });
  if (!ACTIONS.includes(input.action)) return send(res, 400, { error: "Choose merge, retry or reject." });
  const decision = request(app.dir, id, input.action, typeof input.note === "string" ? input.note : "");
  const now = config.applyDecisions === false ? false : applySoon(config, app);
  return send(res, 202, { decision, message: now ? "The orchestrator is carrying it out now." : "The orchestrator is busy. It carries this out at the start of its next run." });
}

function preview(res, app, id) {
  const found = tickets(app).find((item) => item.id === id);
  if (found === undefined) return send(res, 404, { error: "No such ticket." });
  const ref = previewRef(app, id);
  if (ref === undefined) return send(res, 400, { error: "This ticket cannot be previewed." });
  return send(res, 202, startPreview(app, id, ref));
}

async function post(config, req, res, app, parts) {
  if (!sameOrigin(req) || !String(req.headers["content-type"] ?? "").startsWith("application/json")) return send(res, 403, { error: "This request did not come from the page." });
  const input = await readBody(req);
  if (parts.length === 3 && parts[0] === "tickets" && parts[2] === "decision") return decide(config, res, app, parts[1], input);
  if (parts.length === 3 && parts[0] === "tickets" && parts[2] === "preview") return preview(res, app, parts[1]);
  if (parts.length === 2 && parts[0] === "preview" && parts[1] === "stop") return send(res, 200, { stopped: stopPreview(app) });
  return send(res, 404, { error: "No such action." });
}

function logRoute(config, res, app, id, query) {
  const steps = ticketLog(app, config.claudeHome, id, query.get("run") || undefined, query.get("after") || undefined);
  return steps === undefined ? send(res, 404, { error: "No such ticket." }) : send(res, 200, steps);
}

async function get(config, res, app, parts, query) {
  if (parts.length === 1 && parts[0] === "tickets") return send(res, 200, tickets(app, config.claudeHome));
  if (parts.length === 1 && parts[0] === "monitoring") return send(res, 200, await monitoring(app, { token: config.glitchtipToken, ttlMs: config.monitoringTtlMs }));
  if (parts.length === 3 && parts[0] === "tickets" && parts[2] === "log") return logRoute(config, res, app, parts[1], query);
  if (parts.length === 2 && parts[0] === "tickets") {
    const found = await ticket(app, config.claudeHome, parts[1]);
    return found ? send(res, 200, found) : send(res, 404, { error: "No such ticket." });
  }
  return send(res, 404, { error: "Nothing here." });
}

async function machineReport(machines, req, res, name) {
  if (!MACHINE_NAME.test(name)) return send(res, 400, { error: "Bad name." });
  if (!sameOrigin(req) || !String(req.headers["content-type"] ?? "").startsWith("application/json")) return send(res, 403, { error: "This request did not come from a reporter." });
  if (!machines.record(name, await readBody(req, REPORT_LIMIT))) return send(res, 429, { error: "Too many machines report here already." });
  return send(res, 202, { ok: true });
}

const UNREACHABLE = "GitHub cannot be reached, so tickets filed by pull request may be missing";

function asks(home) {
  const said = listApps(home).flatMap((app) => {
    const { unreachable, stuck } = filedRecord(app.repo);
    return [rejectsLog(app.repo) && ALLOW_LOG, unreachable && UNREACHABLE, stuck && `a merged ticket cannot be brought into the ticket copy, because ${stuck}`].filter(Boolean).map((words) => `${app.name}: ${words}`);
  });
  return said.length > 0 ? said.join(" · ") : undefined;
}

function workforce(config, machines, history, startedAt) {
  const apps = listApps(config.home).map((app) => ({ name: app.name, tickets: tickets(app, config.claudeHome), running: runHolds(app.dir), sensors: sensorKinds(settings(app)) }));
  const count = headcount(apps, machines.list());
  history.record(count);
  return { ...count, history: history.list(), build: buildInfo(config, startedAt), disk: shortage(config.home, config), free: freeOf(config.home, config), ask: asks(config.home) };
}

function withRunCommand(config, apps) {
  for (const app of apps) if (app.run.state === "stopped") app.run.command = (config.runCommand ?? RUN_COMMAND_DEFAULT).replace("{repo}", app.repo);
  return apps;
}

function buildInfo(config, startedAt) {
  if (config.buildFile && existsSync(config.buildFile)) return { hash: readFileSync(config.buildFile, "utf8").trim(), startedAt };
  const hash = createHash("sha1").update(readFileSync(join(here, "public/index.html"))).digest("hex").slice(0, 12);
  return { hash, startedAt };
}

async function api(config, machines, history, startedAt, req, res, path, query) {
  if (path === "/api/overview") return send(res, 200, withRunCommand(config, await overviewNow(config.home, config.claudeHome)));
  if (path === "/api/recent" && req.method === "GET") return send(res, 200, finished(config.home));
  if (path === "/api/workforce" && req.method === "GET") return send(res, 200, workforce(config, machines, history, startedAt));
  if (path === "/api/machines" && req.method === "GET") return send(res, 200, machines.list());
  if (path.startsWith("/api/machines/") && req.method === "POST") return machineReport(machines, req, res, decodeURIComponent(path.slice("/api/machines/".length)));
  const [, , kind, name, ...parts] = path.split("/").map(decodeURIComponent);
  const app = kind === "apps" ? listApps(config.home).find((item) => item.name === name) : undefined;
  if (app === undefined) return send(res, 404, { error: "No such project." });
  if (parts.some((part) => !/^[\w.-]+$/.test(part))) return send(res, 400, { error: "Bad name." });
  return req.method === "POST" ? post(config, req, res, app, parts) : get(config, res, app, parts, query);
}

async function login(config, req, res) {
  if (!sameOrigin(req)) return send(res, 403, { error: "This request did not come from the page." });
  const input = await readBody(req);
  if (!same(input.token ?? "", config.token)) return send(res, 401, { error: "That is not the access word." });
  res.setHeader("set-cookie", `mc=${encodeURIComponent(config.token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000`);
  return send(res, 200, { ok: true });
}

function publicFile(config, file) {
  const content = readFileSync(join(here, "public", file));
  return config.viewOnly && file === "index.html" ? content.toString().replace("<body>", '<body class="viewonly">') : content;
}

async function lookForFiled(config, app, everyMs, levelled) {
  const { base = "main", publish } = json(join(app.dir, "orchestrator.json"), {});
  const project = { repo: app.repo, home: app.dir, ghBin: config.ghBin, base, publish: publish === "off" ? undefined : publish };
  await askFiled(project, { everyMs });
  if (config.viewOnly || Date.now() - (levelled.get(app.name) ?? 0) < everyMs || !filedRecord(app.repo).tickets.some((one) => one.merged)) return;
  levelled.set(app.name, Date.now());
  await levelFiled(project);
}

export function watchFiled(config, everyMs = ASK_EVERY_MS) {
  const busy = new Set();
  const levelled = new Map();
  const look = () => {
    for (const app of listApps(config.home).filter((one) => !busy.has(one.name))) {
      busy.add(app.name);
      lookForFiled(config, app, everyMs, levelled)
        .catch((error) => console.error(`mission control: ${app.name}: ${error.message}`))
        .finally(() => busy.delete(app.name));
    }
  };
  look();
  const timer = setInterval(look, Math.min(1000, everyMs));
  return () => clearInterval(timer);
}

export function createMissionControl(config) {
  const machines = createMachines();
  const history = createHistory({ everyMs: config.workforceSampleMs });
  const startedAt = new Date().toISOString();
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const path = url.pathname;
      if (req.method === "POST" && path === "/login" && config.token) return await login(config, req, res);
      const open = PUBLIC_FILES.get(req.url.split("?")[0]);
      if (open) return send(res, 200, publicFile(config, open.file), open.type);
      if (!path.startsWith("/api/")) return send(res, 404, { error: "Nothing here." });
      if (config.token && !same(cookie(req, "mc"), config.token) && !same(bearer(req), config.token)) return send(res, 401, { error: "Sign in first." });
      if (config.viewOnly && req.method !== "GET") return send(res, 403, { error: VIEW_ONLY });
      return await api(config, machines, history, startedAt, req, res, path, url.searchParams);
    } catch (error) {
      if (!res.headersSent) send(res, 400, { error: error.message });
    }
  });
}

function wildcardHost(host) {
  return host === "0.0.0.0" || host === "::" || host === "";
}

function holderOf(port) {
  try {
    const out = execFileSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN"], { encoding: "utf8" }).trim().split("\n");
    const line = out[1];
    if (line === undefined) return "another process";
    const [name, pid] = line.trim().split(/\s+/);
    return `${name} (pid ${pid})`;
  } catch {
    return "another process";
  }
}

export function claimLoopback(server, host, port) {
  if (!wildcardHost(host)) return Promise.resolve(undefined);
  const handler = server.listeners("request")[0];
  const loopback = createServer(handler);
  return new Promise((resolve, reject) => {
    loopback.once("error", reject);
    loopback.listen(port, "127.0.0.1", () => resolve(loopback.unref()));
  });
}

function probeLoopback(port) {
  const probe = createServer();
  return new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(port, "127.0.0.1", () => probe.close(resolve));
  });
}

async function listenGuarded(server, host, port, onReady) {
  if (wildcardHost(host)) {
    try {
      await probeLoopback(port);
    } catch (error) {
      if (error.code !== "EADDRINUSE") throw error;
      console.error(`mission control: 127.0.0.1:${port} is already taken by ${holderOf(port)}`);
      process.exitCode = 1;
      return;
    }
  }
  server.on("error", (error) => {
    if (error.code !== "EADDRINUSE") throw error;
    console.error(`mission control: ${host}:${port} is already taken by ${holderOf(port)}`);
    process.exitCode = 1;
  });
  const listening = await new Promise((resolve) => {
    server.once("listening", () => resolve(true));
    server.once("error", () => resolve(false));
    server.listen(port, host);
  });
  if (!listening) return;
  try {
    await claimLoopback(server, host, port);
  } catch (error) {
    if (error.code !== "EADDRINUSE") throw error;
  }
  onReady();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = process.env;
  const config = {
    home: env.ACHENTIC_HOME ?? join(homedir(), ".achentic"),
    claudeHome: env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"),
    token: env.ACHENTIC_MC_TOKEN ?? "",
    glitchtipToken: env.ACHENTIC_GLITCHTIP_TOKEN ?? "",
    runCommand: env.ACHENTIC_MC_RUN_COMMAND ?? RUN_COMMAND_DEFAULT,
    buildFile: env.ACHENTIC_MC_BUILD_FILE || undefined,
    minFreeGb: minFreeGb(),
    viewOnly: env.ACHENTIC_MC_VIEW_ONLY === "1",
    ghBin: env.ACHENTIC_GH_BIN ?? "gh",
  };
  const host = env.ACHENTIC_MC_HOST ?? "127.0.0.1";
  const port = Number(env.ACHENTIC_MC_PORT ?? 4400);
  await listenGuarded(createMissionControl(config), host, port, () => {
    watchFiled(config);
    console.log(`mission control on http://${host}:${port}  (projects from ${config.home})`);
  });
}
