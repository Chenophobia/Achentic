import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createServer as serve } from "node:http";
import { join } from "node:path";
import { writeWhole } from "./files.mjs";
import { Refused } from "./hub.mjs";
import { CALLS, answer } from "./line.mjs";
import { folderOf, quiet } from "./git.mjs";

const PAGE = new URL("../page/", import.meta.url);
const FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/page.css": ["page.css", "text/css; charset=utf-8"],
  "/icon.svg": ["icon.svg", "image/svg+xml"],
  "/icon-180.png": ["icon-180.png", "image/png"],
  "/icon-192.png": ["icon-192.png", "image/png"],
};
const HEADERS = {
  "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "no-store",
};
const MOST_BYTES = 2_000_000;
const SOON_MS = 4_000;
const LISTED = ["id", "project", "title", "status", "by", "kind", "created", "mergedAt", "note", "tested", "pull", "machine", "paused", "version", "after", "job"];
const DETAILS = ["text", "summary", "stopReason", "remarks", "verdict", "lane", "why", "steps", "activity"];
const pick = (one, fields) => Object.fromEntries(fields.filter((name) => one[name] !== undefined).map((name) => [name, one[name]]));

const digest = (text) => createHash("sha256").update(String(text)).digest();

export function createPage({ home, hub, door, releases, copies, log = () => {} }) {
  const key = randomBytes(32).toString("base64url");
  const secret = digest(key);
  const notices = new Map();
  const changed = new Map();

  const listed = (one) => ({
    ...pick(one, LISTED),
    now: one.now && pick(one.now, ["phase", "since", "quiet"]),
    pausedBySettings: hub.isPaused(one) && !one.paused,
    repairing: Boolean(one.feedback),
    held: releases.recordOf(one.project).held.includes(one.id),
  });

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

  function projects() {
    return Object.keys(hub.store.projects.value).map((id) => {
      const { name, ais, live, copy, repo } = hub.project(id);
      return { id, name, ais, repo, url: live?.url, copy: copy && { url: copy.url ?? `http://127.0.0.1:${copy.port}`, ...copies.states[id] }, releases: releases.recordOf(id).list.map(({ version, at, status, notes }) => ({ version, at, status, notes })), live: releases.liveOf(id)?.version, next: releases.next?.get(id), also: releases.also.get(id) ?? [], busy: releases.busy.get(id), notice: notices.get(id) };
    });
  }

  async function state(owner, id) {
    const snapshot = { owner, now: Date.now(), settings: hub.store.settings.value, queue: hub.order().map((one) => one.id), requests: hub.store.all().map(listed), projects: projects(), computers: hub.computers(), joining: hub.joining() };
    const one = hub.store.requests.get(id);
    if (one) snapshot.ticket = { ...pick(one, DETAILS), id, files: await filesOf(one) };
    return snapshot;
  }

  async function soon(id, work) {
    notices.delete(id);
    const ended = work.then(() => undefined, (error) => {
      notices.set(id, error.message);
      if (!(error instanceof Refused)) log(`${id}: ${error.message}`);
      return error;
    });
    const error = await Promise.race([ended, new Promise((resolve) => setTimeout(resolve, SOON_MS))]);
    if (error) throw error;
    return {};
  }

  const acts = {
    add: ({ project, text, title, idea, after, kind, full, hard, front }) => hub.add({ project, text, title, idea, after, kind, full, hard, by: idea ? "ai" : "owner", ...(front ? { front: Date.now() } : {}) }),
    change: ({ id, what, note }) => hub.change(id, what, { note }),
    set: (input) => hub.set(input),
    "allow computer": (input) => hub.allowMachine(input),
    "remove computer": ({ id }) => hub.dropMachine(id),
    release: ({ project, level, withHeld, expected }) => soon(hub.project(project).id, releases.release(project, { level, withHeld, expected })),
    back: ({ project }) => soon(hub.project(project).id, releases.back(project)),
  };

  async function read(req) {
    const parts = [];
    let size = 0;
    for await (const part of req) {
      size += part.length;
      if (size > MOST_BYTES) throw new Refused("That is too long");
      parts.push(part);
    }
    const input = JSON.parse(Buffer.concat(parts).toString("utf8") || "{}");
    if (typeof input !== "object" || input === null || Array.isArray(input)) throw new Refused("That is not a request");
    return input;
  }

  async function who(req) {
    const admitted = await door.admits(req);
    if (!admitted) return undefined;
    const shown = req.headers["x-achentic-key"];
    if (shown && timingSafeEqual(digest(shown), secret)) return "owner";
    return admitted;
  }

  function fromPage(req) {
    const { origin, host } = req.headers;
    const same = origin === undefined || (URL.canParse(origin) && new URL(origin).host === host);
    return same && String(req.headers["content-type"]).startsWith("application/json");
  }

  async function handle(req, res) {
    const reply = (status, body) => res.writeHead(status, { ...HEADERS, "content-type": "application/json" }).end(JSON.stringify(body));
    const { pathname, searchParams } = new URL(req.url, "http://page");
    const person = await who(req);
    if (!person) return reply(403, { error: "Mission control is closed to this device." });
    if (pathname === "/worker/join" && req.method === "POST") return reply(200, { answer: hub.askToJoin(await read(req)) ?? {} });
    if (pathname.startsWith("/worker/")) {
      const machine = hub.machineOf(String(req.headers.authorization ?? "").replace(/^Bearer /, ""));
      const call = pathname.slice("/worker/".length);
      if (!machine || req.method !== "POST" || !CALLS.includes(call)) return reply(401, { error: "This computer is not allowed yet." });
      const known = hub.store.machines.value[machine];
      const from = String(req.socket.remoteAddress).replace(/^::ffff:/, "");
      if (known.address !== from) {
        known.address = from;
        hub.store.machines.save();
      }
      return reply(200, { answer: await answer(hub, machine, call, await read(req)) });
    }
    if (req.method === "GET" && FILES[pathname]) {
      const [file, type] = FILES[pathname];
      return res.writeHead(200, { ...HEADERS, "content-type": type }).end(readFileSync(new URL(file, PAGE)));
    }
    if (req.method === "GET" && pathname === "/state") return reply(200, await state(person === "owner", searchParams.get("ticket")));
    if (req.method === "GET" && pathname.startsWith("/request/")) return reply(200, hub.request(decodeURIComponent(pathname.slice(9))));
    if (req.method !== "POST" || pathname !== "/do") return reply(404, { error: "There is nothing here" });
    if (person !== "owner" || !fromPage(req)) return reply(403, { error: "Only you can do this, from the signed-in page." });
    const { act, ...input } = await read(req);
    if (!Object.hasOwn(acts, act)) return reply(400, { error: `There is no action ${act}` });
    return reply(200, { answer: (await acts[act](input)) ?? {} });
  }

  const server = serve((req, res) => {
    handle(req, res).catch((error) => {
      if (!(error instanceof Refused) && !(error instanceof SyntaxError)) log(error.stack);
      if (!res.headersSent) res.writeHead(400, { ...HEADERS, "content-type": "application/json" });
      res.end(JSON.stringify({ error: error.message }));
    });
  });

  return {
    async listen(port, host) {
      await new Promise((resolve, reject) => server.once("error", reject).listen(port, host, resolve));
      writeWhole(join(home, "private", "local-key"), key);
      return server.address().port;
    },
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
