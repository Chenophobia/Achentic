import { existsSync, readFileSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { join } from "node:path";
import { json, listApps, logLines, mentions, ticketFiles, tickets } from "../../mission-control/lib/data.mjs";
import { finished } from "../../mission-control/lib/recent.mjs";
import { fenced } from "../../sensors/lib/tickets.mjs";
import { gh } from "./gh.mjs";
import { escaped, shareable } from "./shareable.mjs";

const LIMIT = 60_000;
const CUT_NOTE_ROOM = 150;
const HISTORY_LINES = 100;
const REMOVED = "[removed]";
const NEVER_BUILT = ["waiting", "queued"];
const APP_SETTINGS = ["monitoring.json", "live.json", "orchestrator.json", "preview.json"];
const SECRET_NAME = /token|secret|password|key|dsn|hook/i;
const LONG_CODE = /^(?=.*\d)[\w+/=.-]{20,}$/;
const NAMING_SETTING = /^(?:org|project|statusPage)$/;
const EVERYDAY_HOST = /^(?:github\.com|localhost|127\.0\.0\.1)(?::\d+)?$/;

const REST = "[^\\s\"'`<>()\\[\\],;]*";
const IPV4 = "(?<![\\d.])(?:10(?:\\.\\d{1,3}){3}|172\\.(?:1[6-9]|2\\d|3[01])(?:\\.\\d{1,3}){2}|192\\.168(?:\\.\\d{1,3}){2}|100\\.(?:6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])(?:\\.\\d{1,3}){2}|169\\.254(?:\\.\\d{1,3}){2})(?!\\d|\\.\\d)";
const IPV6 = "(?<![\\w:])\\[?(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f])(?::[0-9a-f]{0,4}){2,7}(?:%\\w+)?\\]?";
const NAMED_HOST = "(?<![\\w-])[\\w-]+(?:\\.[\\w-]+)*\\.(?:ts\\.net|local|lan|home\\.arpa|localdomain)(?![\\w-]|\\.\\w)";
const ROUTER = "(?<![\\w-])(?:[\\w-]+\\.)*(?:fritz\\.box|speedport\\.ip|easy\\.box|o2\\.box|mshome\\.net)(?![\\w-]|\\.\\w)";
const HOST = `(?:${IPV4}|${IPV6}|${NAMED_HOST}|${ROUTER})(?::\\d+)?`;
const MACHINE_HOST = /(?<![\w.-])(?:([\w-]{4,})\.[\w-]+\.ts\.net|((?=[\w-]*[-\d])[\w-]{4,})\.local)(?![\w-]|\.\w)/gi;
const ENDS_SECRET = /(?:token|secret|password|key|dsn|hook)$/i;
const TOKEN = /[^\s"'`<>]+/g;
const PRIVATE = [
  new RegExp(`\\bhttps?://${REST}hook${REST}`, "gi"),
  new RegExp(`(?<![\\w.-])[\\w.-]*/api(?:/v\\d+)?/webhooks/${REST}`, "gi"),
  new RegExp(`hooks?\\.[\\w-]+(?:\\.[\\w-]+)+/${REST}`, "gi"),
  new RegExp(`\\b[a-z][a-z0-9+.-]{0,20}://(?:[^\\s/@]*@)?${HOST}${REST}`, "gi"),
  new RegExp(HOST, "gi"),
  /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}/gu,
  new RegExp(`(?:/private)?/Users/${REST}`, "g"),
  new RegExp(`(?<![\\w.-])/home/${REST}`, "g"),
  new RegExp(`(?<![\\w/])~/${REST}`, "g"),
  /(?<!\w)-(?:Users|home)-[\w-]+/g,
];

export function settingsIn(file) {
  if (!existsSync(file)) return {};
  const lines = [...readFileSync(file, "utf8").matchAll(/^[ \t]*(?:export[ \t]+)?(\w+)=(.*)$/gm)];
  return Object.fromEntries(lines.map(([, name, raw]) => {
    const text = raw.trim();
    return [name, text.match(/^(["'])(.*?)\1/)?.[2] ?? text.split(/\s+#/)[0]];
  }));
}

function privateStrings(value, name = "") {
  if (typeof value === "string") return value.includes("://") || SECRET_NAME.test(name) || NAMING_SETTING.test(name) || LONG_CODE.test(value) ? [value] : [];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, inner]) => privateStrings(inner, Array.isArray(value) ? name : key));
}

function partsOf(value) {
  const [, host, path = ""] = value.match(/^[a-z][a-z0-9+.-]*:\/\/(?:[^\s/@]*@)?([^/\s?#]+)([^\s?#]*)/i) ?? [];
  const hosts = host === undefined || EVERYDAY_HOST.test(host) ? [] : [host, host.replace(/:\d+$/, "")];
  const hook = /hook/i.test(value) ? [path, path.split("/").filter(Boolean).at(-1) ?? ""].filter((part) => part.length >= 8) : [];
  return [...hosts, ...hook];
}

function secretsIn(home) {
  const settings = ["env", "helpers.env"].flatMap((file) => Object.entries(settingsIn(join(home, file))));
  const lists = settings.flatMap(([, value]) => value.split(/[,:;\s]+(?=\/)/));
  const apps = listApps(home);
  const projects = new Set(apps.flatMap((app) => [app.name, app.title]).map((name) => name.toLowerCase()));
  const perApp = apps
    .flatMap((app) => APP_SETTINGS.flatMap((file) => privateStrings(json(join(app.dir, file), {}))))
    .filter((value) => !projects.has(value.toLowerCase()));
  const values = [...settings.map(([, value]) => value), ...lists, ...perApp];
  const anywhere = [...new Set([...values, ...values.flatMap(partsOf)])]
    .filter((value) => value.length >= 6 && !/^\d+$/.test(value))
    .sort((a, b) => b.length - a.length);
  const short = [...settings.filter(([name]) => ENDS_SECRET.test(name)).map(([, value]) => value), ...perApp].filter((value) => value.length >= 3);
  const env = Object.fromEntries(settings);
  const listed = (env.ACHENTIC_PRIVATE_NAMES ?? "").split(/[,\s]+/);
  return { anywhere, short, listed };
}

export function hideSecrets(secrets, text) {
  return secrets.reduce((out, secret) => out.replaceAll(secret, REMOVED), text);
}

function literal(value) {
  return new RegExp(escaped(value), "gi");
}

function wholeWord(word) {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped(word)}(?![\\p{L}\\p{N}])`, "giu");
}

function decoded(text) {
  return text.replaceAll("\\/", "/").replace(/%([0-9a-f]{2})/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

function spansOf(text, patterns) {
  return patterns.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => [match.index, match.index + match[0].length]));
}

function removed(text, spans) {
  let out = "";
  let done = 0;
  for (const [from, to] of spans.toSorted((a, b) => a[0] - b[0])) {
    if (from >= done) out += text.slice(done, from) + REMOVED;
    done = Math.max(done, to);
  }
  return out + text.slice(done);
}

function scrubber(home, apps, message, keep) {
  const relative = (text) => apps.reduce((out, app) => shareable({ home: app.dir, repo: app.repo }, out), text);
  const { anywhere, short, listed } = secretsIn(home);
  const names = [hostname(), hostname().split(".")[0], ...listed].filter((name) => name !== "localhost");
  const values = [...new Set([...anywhere, ...anywhere.map(relative), ...names].filter((value) => value.length >= 4))];
  const hosts = [...[message, ...anywhere].join(" ").matchAll(MACHINE_HOST)].map((match) => match[1] ?? match[2]);
  const words = [...new Set([...hosts, ...short, ...names])].filter((word) => word.length > 1);
  const patterns = [new RegExp(`${escaped(homedir())}(?![\\w-])${REST}`, "gi"), ...PRIVATE, ...values.map(literal), ...words.map(wholeWord)];
  const privateIn = (text) => spansOf(text, patterns);
  const cut = (text) => {
    const encoded = [...text.matchAll(TOKEN)].filter(([token]) => {
      const plain = decoded(token);
      return plain !== token && privateIn(plain).length > 0;
    });
    const found = [...privateIn(text), ...encoded.map((match) => [match.index, match.index + match[0].length])];
    const kept = spansOf(text, keep.map(literal));
    return removed(text, found.filter(([from, to]) => !kept.some(([start, end]) => from >= start && to <= end)));
  };
  return (raw) => cut(cut(relative(raw)));
}

function fit(text) {
  if (text.length <= LIMIT) return text;
  const kept = text.slice(0, LIMIT - CUT_NOTE_ROOM);
  return `${kept}\n\n(The message was full: the last ${text.length - kept.length} characters of what is known were left out here.)`;
}

export function findTicket(home, name) {
  const [, project, id] = String(name).match(/^(.+):([^:]+)$/) ?? [];
  const app = listApps(home).find((item) => item.name === project || item.title === project);
  const found = app && tickets(app).find((item) => item.id === id);
  return found && { app, ticket: found };
}

async function publicRepos(config, apps) {
  const found = await Promise.all(apps.map(async (app) => {
    try {
      const { visibility, url } = JSON.parse(await gh({ ghBin: config.ghBin, repo: app.repo }, ["repo", "view", "--json", "visibility,url"]));
      return visibility === "PUBLIC" ? [{ title: app.title, url }] : [];
    } catch {
      return [];
    }
  }));
  return found.flat();
}

function aboutTicket({ app, ticket }) {
  const file = ticketFiles(app.repo)[ticket.id]?.file;
  const text = ticket.text ?? (file ? readFileSync(file, "utf8") : "Its text was not found.");
  const entry = json(join(app.dir, "state.json"), {}).tickets?.[ticket.id];
  const latest = (entry?.status === "blocked" ? entry.reason : (entry?.finding ?? entry?.reason)) ?? "None.";
  const history = mentions(logLines(app.dir), ticket.id).slice(-HISTORY_LINES).map((line) => `- ${line.at} ${line.text}`);
  return [
    `### The ticket this is about: ${ticket.id} in ${app.title}`,
    fenced(text),
    "### Its latest finding",
    fenced(latest),
    "### Its history",
    history.join("\n") || "Nothing happened to it yet.",
  ];
}

function newestFirst(a, b) {
  const when = ({ ticket }) => ticket.updatedAt ?? (NEVER_BUILT.includes(ticket.status) ? "9" : "0");
  return when(b).localeCompare(when(a)) || (b.ticket.number ?? 0) - (a.ticket.number ?? 0);
}

function ticketLine({ app, ticket }) {
  const waits = ticket.waitsFor?.length ? `, waits for ${ticket.waitsFor.join(", ")}` : "";
  return `- ${app.title} ${ticket.id}: ${ticket.title}. Status ${ticket.status}, tries ${ticket.attempts}, cost $${ticket.cost.toFixed(2)}${waits}`;
}

export async function compose(config, { asker, question, about }) {
  const apps = listApps(config.home);
  const repos = await publicRepos(config, apps);
  const everyTicket = apps.flatMap((app) => tickets(app).map((ticket) => ({ app, ticket }))).sort(newestFirst);
  const message = [
    readFileSync(join(config.helpersDir, "briefing.md"), "utf8").trim(),
    "## Who is asking",
    asker,
    question,
    "## What is known",
    `Private addresses, names and paths were replaced by ${REMOVED}.`,
    ...(about ? aboutTicket(about) : []),
    "### The ten finished last",
    finished(config.home).map((item) => `- ${item.at} ${item.project} ${item.id}: ${item.sentence}`).join("\n") || "None yet.",
    "### Public repositories, which you can clone",
    repos.map((repo) => `- ${repo.title}: ${repo.url}`).join("\n") || "None.",
    "### Every ticket, the newest first",
    everyTicket.map(ticketLine).join("\n") || "None yet.",
  ].join("\n\n");
  return fit(scrubber(config.home, apps, message, repos.map((repo) => repo.url))(message));
}
