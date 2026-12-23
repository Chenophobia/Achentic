import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { json, listApps, logLines, mentions, ticketFiles, tickets } from "../../mission-control/lib/data.mjs";
import { finished } from "../../mission-control/lib/recent.mjs";
import { show, ticketPaths } from "../../sensors/lib/log.mjs";
import { fenced } from "../../sensors/lib/tickets.mjs";
import { gh } from "./gh.mjs";
import { quietGit } from "./proc.mjs";
import { escaped, shareable } from "./shareable.mjs";

const LIMIT = 60_000;
const CUT_NOTE_ROOM = 150;
const HISTORY_LINES = 100;
const REMOVED = "[removed]";
const NEVER_BUILT = ["waiting", "queued"];
const APP_SETTINGS = ["monitoring.json", "live.json", "orchestrator.json", "preview.json"];
const SHORT_TOO = /(?:token|secret|password|key|dsn|hook|org|project|statusPage)$/i;
const ADDRESS = /(?:[a-z][a-z0-9+.-]*:\/\/(?:([^\s/?#]*)@)?|^([^\s/?#@:]+(?::[^\s/?#@]*)?)@|^(?=[\w-]+(?:\.[\w-]+)+(?:\/|:\d)))([^\s/?#]*)([^\s?#]*)(?:\?([^\s#]*))?(?:#(\S*))?/i;

const REST = "[^\\s\"'`<>()\\[\\],;]*";
const SPACED = `${REST}(?:(?:(?: +|')[^\\s"'\`<>()\\[\\],;/]+){1,6}/${REST})*`;
const IPV4 = "(?<!\\d)(?:10(?:\\.\\d{1,3}){3}|172\\.(?:1[6-9]|2\\d|3[01])(?:\\.\\d{1,3}){2}|192\\.168(?:\\.\\d{1,3}){2}|100\\.(?:6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])(?:\\.\\d{1,3}){2}|169\\.254(?:\\.\\d{1,3}){2})(?!\\d)";
const IPV6 = "(?<![0-9a-f])\\[?(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f])(?::[0-9a-f]{0,4}){2,7}(?:%\\w+)?\\]?";
const NAMED_HOST = "(?<![\\w-]|[\\w-]\\.)[\\w-]+(?:\\.[\\w-]+)*\\.(?:ts\\.net|local|lan|internal|home\\.arpa|localdomain)(?![\\w-]|\\.\\w)";
const ROUTER = "(?<![\\w-]|[\\w-]\\.)(?:[\\w-]+\\.)*(?:fritz\\.box|speedport\\.ip|easy\\.box|o2\\.box|mshome\\.net)(?![\\w-]|\\.\\w)";
const HOST = `(?:${IPV4}|${IPV6}|${NAMED_HOST}|${ROUTER})(?::\\d+)?`;
const MACHINE_HOST = /(?<![\w.-])(?:([\w-]{4,})\.([\w-]+)\.ts\.net|((?=[\w-]*[-\d])[\w-]{4,})\.local)(?![\w-]|\.\w)/gi;
const SEPARATORS = /[\s"'`,;:=/\\|&?#@()<>[\]{}]+/;
const QUERY_KEY = /(?<=[?&#])[^?&#=\s"']*=/g;
const TOKEN = /[^\s"'`<>]+/g;
const PRIVATE = [
  new RegExp(`\\bhttps?://${REST}hook${REST}`, "gi"),
  new RegExp(`(?<![\\w.-])[\\w.-]*/api(?:/v\\d+)?/webhooks/${REST}`, "gi"),
  new RegExp(`hooks?\\.[\\w-]+(?:\\.[\\w-]+)+/${REST}`, "gi"),
  new RegExp(`\\b[a-z][a-z0-9+.-]{0,20}://(?:[^\\s/@]*@)?${HOST}${REST}`, "gi"),
  new RegExp(HOST, "gi"),
  /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}/gu,
  new RegExp(`(?:/private)?/Users/${SPACED}`, "g"),
  new RegExp(`/home/${SPACED}`, "g"),
  new RegExp(`(?<![\\w./-])(?:Users|home)/[^\\s/:"']+${SPACED}`, "g"),
  new RegExp(`~(?:[a-z_][\\w.-]*)?/${SPACED}`, "g"),
  /(?<!\w)-(?:Users|home)-[\w-]+/g,
];

function settingLines(file) {
  if (!existsSync(file)) return [];
  const lines = [...readFileSync(file, "utf8").matchAll(/^[ \t]*(?:export[ \t]+)?(\w+)=(.*)$/gm)];
  return lines.map(([, name, raw]) => {
    const text = raw.trim();
    const [, double, single] = text.match(/^(?:"((?:\\.|[^"\\])*)"|'([^']*)')/) ?? [];
    return [name, double?.replace(/\\([\\"$\x60])/g, "$1") ?? single ?? text.split(/\s+#/)[0].replace(/\\(.)/g, "$1"), text.replace(/\s+#[^"']*$/, "")];
  });
}

export function settingsIn(file) {
  return Object.fromEntries(settingLines(file).map(([name, value]) => [name, value]));
}

function namedStrings(value, name = "") {
  if (typeof value === "string" || typeof value === "number") return [[name, String(value)]];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, inner]) => namedStrings(inner, Array.isArray(value) ? name : key));
}

function addressPieces(word) {
  const found = word.match(ADDRESS);
  if (!found) return [];
  const [address, userinfo, mailUser, host, path, query = "", fragment = ""] = found;
  const [user, ...password] = (userinfo ?? mailUser ?? "").split(":");
  const values = [query, fragment].join("&").split(/[&;]/).map((pair) => pair.slice(pair.indexOf("=") + 1));
  return [address, user, password.join(":"), host, path, ...values, fragment];
}

function wordPieces(word) {
  const parts = [...addressPieces(word), ...word.replace(QUERY_KEY, "").split(SEPARATORS), word.replace(/^[^=]*=/, "")];
  return parts.flatMap((part) => [part, part.replace(/\.git$/, "")]);
}

function piecesOf(value) {
  const entries = value.split(/[,;]|[:\s]+(?=\/)/).map((entry) => entry.trim());
  const words = [...value.split(/\s+/), ...value.split(/[\s"',]+/)];
  return [value, ...entries, ...words, ...words.flatMap(wordPieces)].flatMap((piece) => [piece, percentDecoded(piece)]);
}

function secretsIn(home) {
  const projects = new Set(listApps(home).flatMap((app) => [app.name, app.title]).map((name) => name.toLowerCase()));
  const folders = readdirSync(home, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  const settings = [
    ...["env", "helpers.env"].flatMap((file) => settingLines(join(home, file))),
    ...folders.flatMap((folder) => APP_SETTINGS.flatMap((file) => namedStrings(json(join(home, folder.name, file), {})))),
  ];
  const own = (value) => !projects.has(value.toLowerCase());
  const anywhere = [...new Set(settings.flatMap(([, value, written]) => [value, written ?? value].flatMap(piecesOf)))].filter((value) => value.length >= 6 && !/^\d+$/.test(value) && own(value));
  const short = settings.filter(([name, value]) => SHORT_TOO.test(name) && value.length >= 3 && own(value)).map(([, value]) => value);
  const env = Object.fromEntries(settings);
  const listed = (env.ACHENTIC_PRIVATE_NAMES ?? "").split(/[,\s]+/);
  return { anywhere, short, listed, own };
}

export function hideSecrets(secrets, text) {
  return secrets.reduce((out, secret) => out.replaceAll(secret, REMOVED), text);
}

function literal(value) {
  return new RegExp(escaped(value), "gi");
}

function wholeWord(word) {
  return new RegExp(`(?<!(?<!\\\\)[\\p{L}\\p{N}])${escaped(word)}(?![\\p{L}\\p{N}])`, "giu");
}

function decodedOnce(text) {
  return text.replace(/(?:%[0-9a-f]{2})+/gi, (run) => Buffer.from(run.replaceAll("%", ""), "hex").toString());
}

function percentDecoded(text) {
  return decodedOnce(decodedOnce(text));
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
  const { anywhere, short, listed, own } = secretsIn(home);
  const names = [hostname(), hostname().split(".")[0], ...listed].filter((name) => name !== "localhost");
  const values = [...new Set([...anywhere, ...anywhere.map(relative), ...names].filter((value) => value.length >= 4))];
  const hosts = [...[message, ...anywhere].join(" ").matchAll(MACHINE_HOST)].flatMap((match) => match.slice(1)).filter((name) => name && own(name));
  const words = [...new Set([...hosts, ...short, ...names])].filter((word) => word.length > 1);
  const patterns = [new RegExp(`${escaped(homedir())}(?![\\w-])${SPACED}`, "gi"), ...PRIVATE, ...values.map(literal), ...words.map(wholeWord)];
  const privateIn = (text) => spansOf(text, patterns);
  const cut = (text) => {
    const encoded = [...text.matchAll(TOKEN)].filter(([token]) => {
      const plain = percentDecoded(token);
      return plain !== token && privateIn(plain).length > 0;
    });
    const found = [...privateIn(text), ...encoded.map((match) => [match.index, match.index + match[0].length])];
    const kept = spansOf(text, keep.map(literal));
    return removed(text, found.filter(([from, to]) => !kept.some(([start, end]) => from >= start && to <= end)));
  };
  return (raw) => cut(cut(relative(stripVTControlCharacters(raw).replaceAll("\\/", "/"))));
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

function removedText(repo, id) {
  const found = ticketPaths(id).map((path) => ({ path, removed: quietGit(repo, "log", "-1", "--full-history", "--diff-filter=D", "--format=%H", "--", path) }));
  return found.filter((one) => one.removed).map((one) => show(repo, `${one.removed}^`, one.path))[0];
}

function aboutTicket({ app, ticket }) {
  const file = ticketFiles(app.repo)[ticket.id]?.file;
  const text = ticket.text ?? (file ? readFileSync(file, "utf8") : (removedText(app.repo, ticket.id) ?? "Its text was not found."));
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
