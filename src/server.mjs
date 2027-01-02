import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer as serve } from "node:http";
import { isIP } from "node:net";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { board, isAiWork, live, ticketState, ticketTldr, tokenUsage, workClock } from "../page/tickets.mjs";
import { projectFeatures, screenPath } from "./features.mjs";
import { writeWhole } from "./files.mjs";
import { Refused } from "./hub.mjs";
import { CALLS, answer } from "./line.mjs";
import { folderOf, quiet } from "./git.mjs";
import { canRelease, SELF } from "./release.mjs";

const PAGE = new URL("../page/", import.meta.url);
const FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/tickets.mjs": ["tickets.mjs", "text/javascript; charset=utf-8"],
  "/releases.mjs": ["releases.mjs", "text/javascript; charset=utf-8"],
  "/paths.mjs": ["paths.mjs", "text/javascript; charset=utf-8"],
  "/projects.mjs": ["projects.mjs", "text/javascript; charset=utf-8"],
  "/hive.mjs": ["hive.mjs", "text/javascript; charset=utf-8"],
  "/charts.mjs": ["charts.mjs", "text/javascript; charset=utf-8"],
  "/settings.mjs": ["settings.mjs", "text/javascript; charset=utf-8"],
  "/page.css": ["page.css", "text/css; charset=utf-8"],
  "/icon.svg": ["icon.svg", "image/svg+xml"],
  "/icon-180.png": ["icon-180.png", "image/png"],
  "/icon-192.png": ["icon-192.png", "image/png"],
};
const PAGE_FILES = Object.values(FILES).filter(([, type]) => type.startsWith("text/")).map(([file]) => new URL(file, PAGE));
const HEADERS = {
  "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "no-store",
};
const MOST_BYTES = 2_000_000;
const SOON_MS = 4_000;
const LISTED = ["id", "project", "title", "tldr", "builtTldr", "removed", "problem", "status", "by", "kind", "created", "mergedAt", "since", "waiting", "clockPausedAt", "note", "tested", "lane", "pull", "machine", "paused", "version", "after", "job"];
const DETAILS = ["text", "summary", "stopReason", "remarks", "verdict", "lane", "why", "activity"];
const COMMANDS = ["list", "show", "add", "tldr", "change", "pause", "release", "back", "features"];
const commandFrom = ({ from }) => from === "Claude" ? "Claude" : "A command";
const pick = (one, fields) => Object.fromEntries(fields.filter((name) => one[name] !== undefined).map((name) => [name, one[name]]));
const isTicket = (one) => one.job !== "features";

const digest = (text) => createHash("sha256").update(String(text)).digest();

let pageStamp;
let pageVersion;
function versionOfPage() {
  const stamp = PAGE_FILES.map((file) => statSync(file).mtimeMs).join(",");
  if (stamp !== pageStamp) {
    const hash = createHash("sha256");
    for (const file of PAGE_FILES) hash.update(readFileSync(file));
    pageVersion = hash.digest("hex");
    pageStamp = stamp;
  }
  return pageVersion;
}

function numberPart(req, path) {
  if (path === "/page-number") return;
  if (path.startsWith("/worker/")) return COMMANDS.includes(path.slice("/worker/".length)) ? "command" : undefined;
  if (req.method === "GET") {
    if (path === "/state" || path === "/") {
      if (req.headers["x-achentic-refresh"] === "1") return;
      return path === "/" ? "page" : "state";
    }
    if (Object.hasOwn(FILES, path)) return;
    if (path.startsWith("/request/")) return "state";
  }
  return path === "/do" ? "action" : "other";
}

function browserDevice(req) {
  const peer = req.socket.remoteAddress;
  if (/^(::1$|(::ffff:)?127\.)/.test(peer)) {
    const forwarded = req.headers["cf-access-jwt-assertion"] !== undefined ? req.headers["cf-connecting-ip"]
      : req.headers["tailscale-user-login"] !== undefined ? req.headers["x-forwarded-for"]?.split(",").at(-1).trim() : undefined;
    if (forwarded && isIP(forwarded)) return forwarded;
  }
  return peer;
}

export function createPage({ home, hub, door, releases, copies, installed, notice, ownNumbers, log = () => {} }) {
  const version = () => digest(versionOfPage() + (installed?.commit ?? "")).toString("hex");
  const file = join(home, "private", "local-key");
  let key;
  try {
    key = readFileSync(file, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    key = randomBytes(32).toString("base64url");
    writeWhole(file, key);
  }
  const secret = digest(key);
  const notices = new Map();
  const changed = new Map();

  const listed = (one) => ({
    ...pick(one, LISTED),
    droppedAt: one.status === "dropped" ? one.droppedAt ?? one.steps?.findLast(({ what }) => what === "Dropped it. Its branch is kept.")?.at : undefined,
    workedMs: workClock(one).worked,
    now: one.now && pick(one.now, ["phase", "since", "quiet"]),
    repairing: Boolean(one.feedback),
    releasable: canRelease(hub.project(one.project)),
    held: releases.recordOf(one.project).held.includes(one.id),
    see: seeIt(one),
  });

  const queueState = () => {
    const { paused, pausedProjects } = hub.store.settings.value;
    return { now: Date.now(), settings: { paused, pausedProjects }, queue: hub.order().filter(isTicket).map((one) => one.id),
      requests: hub.store.all().filter(isTicket).map(listed), computers: hub.computers() };
  };
  const details = (one) => ({ ...pick(one, DETAILS), steps: (one.steps ?? []).map(({ cost, ...step }) => step) });
  const ticketOf = (id) => {
    const one = hub.request(id);
    if (!isTicket(one)) throw new Refused("See the scan on the project's Features page.");
    return one;
  };
  const readTicket = async (id) => {
    const one = ticketOf(id);
    return { ...listed(one), ...details(one), files: await filesOf(one) };
  };
  const describe = (one, state) => {
    const { words, what } = ticketState(one, state);
    return { ...one, state: words, current: what, projectName: hub.project(one.project).name };
  };

  async function filesOf(one) {
    if (one.files || one.status !== "merged" || one.job || !/^[0-9a-f]{40,64}$/.test(one.commit ?? "")) return one.files;
    const clone = join(folderOf(home, hub.project(one.project)), "clone");
    if (!existsSync(join(clone, "HEAD"))) return undefined;
    if (!changed.has(one.commit)) {
      if (changed.size >= 100) changed.delete(changed.keys().next().value);
      changed.set(one.commit, quiet(clone, "diff-tree", "--root", "--no-commit-id", "--name-only", "-r", "-z", one.commit).then((paths) => {
        if (paths === undefined) changed.delete(one.commit);
        return paths?.split("\0").filter(Boolean);
      }));
    }
    return changed.get(one.commit);
  }

  function seeIt(one) {
    const path = screenPath(one.screen);
    const copy = hub.project(one.project).copy;
    if (one.status !== "merged" || !path || !copy || !copies.states[one.project]?.up) return;
    const url = URL.parse(copy.url ?? `http://127.0.0.1:${copy.port}`);
    if (url?.protocol !== "http:" && url?.protocol !== "https:") return;
    url.pathname = url.pathname.replace(/\/$/, "") + path;
    url.search = "";
    url.hash = "";
    return url.href;
  }

  function projects(now) {
    const requests = hub.store.all();
    return Object.keys(hub.store.projects.value).map((id) => {
      const { name, ais, workers, live, copy, repo } = hub.project(id);
      const record = releases.recordOf(id);
      const current = releases.liveOf(id)?.version;
      const tickets = requests.filter((one) => one.project === id && !one.job);
      const { features, usage } = projectFeatures(hub.store, id, tickets, record.held, current);
      const steps = requests.filter((one) => one.project === id).flatMap((one) => one.steps ?? []).filter(isAiWork);
      if (usage) steps.push(usage);
      const spans = [now - 7 * 86_400_000, now - 30 * 86_400_000, 0].map((since) => {
        return { ...tokenUsage(steps.filter((step) => step.at >= since)), added: features.filter((item) => item.added >= since).length };
      });
      return {
        id, name, ais, workers, repo, url: live?.url, releasable: canRelease({ id, live }),
        copy: copy && { url: copy.url ?? `http://127.0.0.1:${copy.port}`, ...copies.states[id] },
        releases: record.list.map(({ version, at, status, notes, requests, previousRestarted }) => ({ version, at, status, notes, requests, previousRestarted })),
        live: current, next: releases.next?.get(id), also: releases.also.get(id) ?? [], busy: releases.busy.get(id),
        waitingForStep: id === SELF && hub.waitingForStep(),
        notice: notices.has(id) ? notices.get(id) : notice?.(id),
        features, spans, finder: hub.featureStatus(id),
      };
    });
  }

  async function state(owner, id, settings, project) {
    if (settings && owner) hub.migrateProjectLimits();
    const queue = queueState();
    const snapshot = { owner, achentic: installed, pageVersion: version(), ...queue, projects: projects(queue.now), joining: hub.joining() };
    if (snapshot.projects.some(({ id }) => id === project)) {
      try {
        const history = hub.store.numbers?.read(project);
        snapshot.numbers = { project, history, down: Boolean(hub.store.watch.value.active?.[`app:${project}`]) };
      } catch {
        snapshot.numbers = { project, unavailable: true };
      }
    }
    const one = hub.store.requests.get(id);
    if (one && isTicket(one)) snapshot.ticket = { ...details(one), id, files: await filesOf(one) };
    return snapshot;
  }

  async function soon(id, work) {
    notices.set(id, undefined);
    const ended = work.then(() => undefined, (error) => {
      notices.set(id, error.message);
      if (!(error instanceof Refused)) log(`${id}: ${error.message}`);
      return error;
    });
    const error = await Promise.race([ended, new Promise((resolve) => setTimeout(resolve, SOON_MS).unref())]);
    if (error) throw error;
    return {};
  }

  const acts = {
    list: () => {
      const state = queueState();
      const groups = board(state);
      return {
        paused: state.settings.paused,
        pausedProjects: state.settings.pausedProjects.map((id) => hub.project(id).name),
        groups: Object.fromEntries(Object.entries(groups).map(([name, tickets]) => [name, tickets.map((one) => describe(one, state))])),
      };
    },
    show: ({ id }) => {
      const one = ticketOf(id);
      const state = queueState();
      const ticket = listed(one);
      return { ...describe({ ...ticket, ...details(one) }, state), tldr: ticketTldr(ticket), activity: live(one, state) };
    },
    add: ({ project, text, title, tldr, idea, after, kind, full, hard, front }, from) => {
      const made = hub.add({ project, text, title, tldr, idea, after, kind, full, hard, from, by: idea ? "ai" : "owner", ...(front ? { front: Math.max(Date.now(), hub.order()[0]?.front ?? 0) + 1 } : {}) });
      return { id: made.id, title: made.title };
    },
    tldr: async ({ id, tldr, title }, from) => {
      const work = hub.merging(id);
      if (work) await work.catch(() => {});
      const before = { ...hub.request(id) };
      const one = hub.change(id, "tldr", { note: tldr, title, from });
      await releases.correctNotes(before, one);
      return { title: one.title, tldr: one.tldr };
    },
    change: async ({ id, what, note, both, ownerAsked }, from) => {
      const work = hub.merging(id);
      if (work && what !== "pause") await work.catch(() => {});
      const { status } = hub.change(id, what, { note, both, from, ownerAsked });
      return { status };
    },
    pause: async ({ target, paused, note, ownerAsked }, from) => {
      if (typeof paused !== "boolean") throw new Refused("Say whether work should pause or go on");
      if (hub.store.requests.has(target)) await acts.change({ id: target, what: paused ? "pause" : "resume", note, ownerAsked }, from);
      else if (target && target !== "everything") hub.set({ project: target, pausedProject: paused }, from, note);
      else hub.set({ paused }, from, note);
      return { status: paused ? "Paused" : "Goes on" };
    },
    set: (input, from) => hub.set(input, from),
    "undo setting": ({ id }) => hub.undo(id),
    "allow computer": (input) => hub.allowMachine(input),
    "remove computer": ({ id }) => hub.dropMachine(id),
    release: ({ project, level, withHeld, expected }, from) => soon(hub.project(project).id, releases.release(project, { level, withHeld, expected, from })),
    features: ({ project }) => hub.findFeatures(project, releases.liveOf(project)),
    back: ({ project, expected }, from) => soon(hub.project(project).id, releases.back(project, { from, expected })),
  };

  async function read(req, limit = MOST_BYTES) {
    const parts = [];
    let size = 0;
    for await (const part of req) {
      size += part.length;
      if (size > limit) throw new Refused("That is too long");
      parts.push(part);
    }
    let input;
    try {
      input = JSON.parse(Buffer.concat(parts).toString("utf8") || "{}");
    } catch {
      throw new Refused("That is not a request");
    }
    if (typeof input !== "object" || input === null || Array.isArray(input)) throw new Refused("That is not a request");
    return input;
  }

  async function who(req) {
    const admitted = await door.admits(req);
    if (!admitted) return undefined;
    const shown = req.headers["x-achentic-key"];
    if (shown && timingSafeEqual(digest(shown), secret)) return "hub";
    return admitted;
  }

  function fromPage(req) {
    const { origin, host } = req.headers;
    const same = origin === undefined || (URL.canParse(origin) && new URL(origin).host === host);
    return same && String(req.headers["content-type"]).startsWith("application/json");
  }

  async function handle(req, res) {
    const began = performance.now();
    const reply = (status, body) => res.writeHead(status, { ...HEADERS, "content-type": "application/json" }).end(JSON.stringify(body));
    const { pathname, search, searchParams } = new URL(req.url, "http://page");
    let part = ownNumbers && numberPart(req, pathname);
    if (ownNumbers) res.once("finish", () => {
      if (part || res.statusCode >= 500) ownNumbers.request(part ?? (pathname === "/state" ? "state" : pathname === "/" ? "page" : "other"),
        res.statusCode, (performance.now() - began) / 1000);
    });
    const person = await who(req);
    if (!person) return reply(403, { error: "Mission control is closed to this device." });
    const owner = person === "owner" || person === "hub";
    if (ownNumbers && pathname === "/page-number" && req.method === "POST") {
      const { origin, host, "sec-fetch-site": site } = req.headers;
      const sameOrigin = site === undefined ? origin === URL.parse(`http://${host}`)?.origin : site === "same-origin";
      if (!origin || !sameOrigin || !fromPage(req)) return reply(403, {});
      if (!ownNumbers.allows(browserDevice(req))) return reply(429, {});
      if (search || !ownNumbers.browser(await read(req, 256))) return reply(400, {});
      return res.writeHead(204, HEADERS).end();
    }
    if (pathname === "/worker/join" && req.method === "POST") return reply(200, { answer: hub.askToJoin(await read(req)) ?? {} });
    if (pathname.startsWith("/worker/")) {
      const machine = hub.machineOf(String(req.headers.authorization ?? "").replace(/^Bearer /, ""));
      const call = pathname.slice("/worker/".length);
      if (!machine || req.method !== "POST" || !(CALLS.includes(call) || COMMANDS.includes(call))) return reply(401, { error: "This computer is not allowed yet." });
      const known = hub.store.machines.value[machine];
      const input = await read(req);
      if (hub.store.machines.value[machine] !== known) return reply(401, { error: "This computer is not allowed yet." });
      const from = String(req.socket.remoteAddress).replace(/^::ffff:/, "");
      if (known.address !== from) {
        known.address = from;
        hub.store.machines.save();
      }
      const result = COMMANDS.includes(call) ? await acts[call](input, commandFrom(input)) : await answer(hub, machine, call, input);
      return reply(200, { answer: result });
    }
    if (req.method === "GET" && FILES[pathname]) {
      const [file, type] = FILES[pathname];
      const body = pathname === "/" ? readFileSync(PAGE_FILES[0], "utf8").replaceAll("__PAGE_VERSION__", version()) : readFileSync(new URL(file, PAGE));
      return res.writeHead(200, { ...HEADERS, "content-type": type }).end(body);
    }
    if (req.method === "GET" && pathname === "/state") return reply(200, await state(owner, searchParams.get("ticket"), searchParams.has("settings"), searchParams.get("numbers")));
    if (req.method === "GET" && pathname.startsWith("/request/")) return reply(200, await readTicket(decodeURIComponent(pathname.slice(9))));
    if (req.method !== "POST" || pathname !== "/do") return reply(404, { error: "There is nothing here" });
    if (person === "hub") part = "command";
    if (!owner || !fromPage(req)) return reply(403, { error: "Only you can do this, from the signed-in page." });
    const { act, ...input } = await read(req);
    if (!Object.hasOwn(acts, act)) return reply(400, { error: `There is no action ${act}` });
    return reply(200, { answer: (await acts[act](input, person === "hub" ? commandFrom(input) : "Mission control")) ?? {} });
  }

  const server = serve((req, res) => {
    handle(req, res).catch((error) => {
      const refused = error instanceof Refused || error instanceof URIError;
      if (!refused) log(error.stack);
      if (!res.headersSent) res.writeHead(refused ? 400 : 500, { ...HEADERS, "content-type": "application/json" });
      res.end(JSON.stringify({ error: error.message }));
    });
  });

  return {
    async listen(port, host) {
      await new Promise((resolve, reject) => server.once("error", reject).listen(port, host, resolve));
      return server.address().port;
    },
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
