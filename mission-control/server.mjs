#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { freeOf, lowSpace, minFreeGb, shortage, warnFreeGb } from "../orchestrator/lib/disk.mjs";
import { steer } from "../orchestrator/lib/workers.mjs";
import { listApps } from "./lib/data.mjs";
import { cameFromElsewhere, createDoor, doorFrom } from "./lib/door.mjs";
import { createMemory, createProbe } from "./lib/memory.mjs";
import { originOf } from "./lib/origin.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const BODY_LIMIT = 20_000;
const JSON_TYPE = "application/json; charset=utf-8";
const HTML_TYPE = "text/html; charset=utf-8";
const VIEW_ONLY = "This copy of mission control only shows. Nothing can be changed here.";
const REFUSED = "Mission control does not open this way. Use your private network, the public address with its sign-in, or the machine it runs on. The file setup/SETUP.md says how.";
const REFUSED_PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Achentic</title><body style="font:18px/1.5 system-ui;max-width:32em;margin:3em auto;padding:0 1em"><p>${REFUSED}</p>`;
const PUBLIC_FILES = new Map([
  ["/", { file: "index.html", type: HTML_TYPE }],
  ["/page.css", { file: "page.css", type: "text/css; charset=utf-8" }],
  ["/page.js", { file: "page.js", type: "text/javascript; charset=utf-8" }],
  ["/icon.svg", { file: "icon.svg", type: "image/svg+xml" }],
  ["/icon-180.png", { file: "icon-180.png", type: "image/png" }],
  ["/icon-192.png", { file: "icon-192.png", type: "image/png" }],
]);

function write(res, status, payload, type = JSON_TYPE) {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "x-frame-options": "DENY" });
  res.end(payload);
}

function send(res, status, body) {
  write(res, status, JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let text = "";
    req.on("data", (chunk) => {
      text += chunk;
      if (text.length > BODY_LIMIT) reject(new Error("too large"));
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

function readerFor(config) {
  const startedAt = new Date().toISOString();
  const waiting = new Map();
  let worker;
  let asked = 0;

  function start() {
    const { freeGb, probe, door, ...data } = config;
    const made = new Worker(new URL("./lib/worker.mjs", import.meta.url), { workerData: { ...data, startedAt } });
    const lost = (error) => {
      if (worker !== made) return;
      worker = undefined;
      for (const { reject } of waiting.values()) reject(error);
      waiting.clear();
    };
    made.on("message", ({ id, status, payload }) => {
      waiting.get(id)?.resolve({ status, payload });
      waiting.delete(id);
    });
    made.on("error", lost);
    made.on("exit", () => lost(new Error("the reader stopped")));
    made.unref();
    return made;
  }

  return (message) => {
    worker ??= start();
    asked += 1;
    const id = asked;
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      worker.postMessage({ ...message, id });
    });
  };
}

async function api(config, ask, memory, req, res, path, search) {
  const posted = req.method === "POST";
  if (posted && !(sameOrigin(req) && String(req.headers["content-type"] ?? "").startsWith("application/json"))) return send(res, 403, { error: "This request did not come from the page." });
  const input = posted ? await readBody(req) : undefined;
  const disk = path === "/api/workforce" ? { disk: shortage(config.home, config) ?? lowSpace(config.home, config), free: freeOf(config.home, config) } : undefined;
  const machine = path === "/api/limits" ? memory.current() : undefined;
  const sure = Boolean(config.token) || cameFromElsewhere(req);
  const { status, payload } = await ask({ method: req.method, path, search, input, from: originOf(req), sure, disk, machine });
  write(res, status, payload);
}

export function startWatcher({ probe, door, ...config }) {
  return new Worker(new URL("./lib/watcher.mjs", import.meta.url), { workerData: { watch: config } });
}

function refuse(res, path) {
  if (path.startsWith("/api/")) return send(res, 403, { error: REFUSED });
  return write(res, 403, REFUSED_PAGE, HTML_TYPE);
}

function steering({ home, minFreeGb, viewOnly, holdTotal }) {
  let memo = {};
  return (reading) => {
    if (!viewOnly && !holdTotal) memo = steer(home, listApps(home), memo, { reading, minFreeGb });
  };
}

export function createMissionControl(config) {
  const door = config.door ?? createDoor();
  const ask = readerFor(config);
  const memory = createMemory({ home: config.home, probe: config.probe, config, readOnly: config.viewOnly, everyMs: config.memoryEveryMs, onReading: steering(config) });
  const server = createServer(async (req, res) => {
    try {
      if (!(await door.admits(req))) return refuse(res, req.url);
      const url = new URL(req.url ?? "/", "http://localhost");
      const path = url.pathname;
      if (req.method === "POST" && path === "/login" && config.token) return await login(config, req, res);
      const open = PUBLIC_FILES.get(req.url.split("?")[0]);
      if (open) return write(res, 200, publicFile(config, open.file), open.type);
      if (!path.startsWith("/api/")) return send(res, 404, { error: "Nothing here." });
      if (config.token && !same(cookie(req, "mc"), config.token) && !same(bearer(req), config.token)) return send(res, 401, { error: "Sign in first." });
      if (config.viewOnly && req.method !== "GET") return send(res, 403, { error: VIEW_ONLY });
      if (path === "/api/memory" && req.method === "GET") return send(res, 200, memory.current());
      return await api(config, ask, memory, req, res, path, url.search);
    } catch (error) {
      if (!res.headersSent) send(res, 400, { error: error.message });
    }
  });
  if (config.probe) server.once("listening", () => memory.start()).once("close", () => memory.stop());
  return server;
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
    runCommand: env.ACHENTIC_MC_RUN_COMMAND,
    buildFile: env.ACHENTIC_MC_BUILD_FILE || undefined,
    minFreeGb: minFreeGb(),
    warnFreeGb: warnFreeGb(),
    viewOnly: env.ACHENTIC_MC_VIEW_ONLY === "1",
    holdTotal: env.ACHENTIC_MC_HOLD_TOTAL === "1",
    probe: env.ACHENTIC_MC_MEMORY_FILE ? async () => JSON.parse(readFileSync(env.ACHENTIC_MC_MEMORY_FILE, "utf8")) : createProbe(),
    memoryEveryMs: env.ACHENTIC_MC_MEMORY_FILE ? 1000 : undefined,
    ghBin: env.ACHENTIC_GH_BIN ?? "gh",
    door: doorFrom(env),
  };
  const host = env.ACHENTIC_MC_HOST ?? "127.0.0.1";
  const port = Number(env.ACHENTIC_MC_PORT ?? 4400);
  await listenGuarded(createMissionControl(config), host, port, async () => {
    startWatcher(config);
    console.log(`mission control on http://${host}:${port}  (projects from ${config.home})`);
    console.log(await config.door.words());
  });
}
