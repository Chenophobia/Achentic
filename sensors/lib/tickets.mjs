import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { git, readJson, readText } from "../../orchestrator/lib/proc.mjs";
import { holdsKey } from "./keys.mjs";
import { readLog, verdictPaths, workDir } from "./log.mjs";

export { verdictPaths, workDir };

export function today(at = Date.now()) {
  return new Date(at).toLocaleDateString("sv-SE");
}

export function openMemory(dir, name, initial) {
  const file = join(dir, name);
  const data = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : initial;
  return { data, save: () => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`) };
}

const TICKET_FILE = /^(?:(\d+)-.*|[A-Z][A-Z0-9]*-(\d+))\.md$/;

export function ticketNumber(name) {
  const match = name.endsWith(".md") ? name.match(TICKET_FILE) : `${name}.md`.match(TICKET_FILE);
  return match ? Number(match[1] ?? match[2]) : undefined;
}

function ticketNumbers(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return ticketNumbers(join(dir, entry.name));
    const number = ticketNumber(entry.name);
    return number === undefined ? [] : [number];
  });
}

function projectKey(repo) {
  const words = basename(repo).split(/[^a-zA-Z0-9]+/).filter(Boolean);
  const letters = words.length > 1 ? words.map((word) => word[0]).join("") : (words[0] ?? "T").slice(0, 3);
  return letters.toUpperCase().replace(/^[^A-Z]+/, "") || "T";
}

export const filedFile = (repo) => join(repo, ".git", "achentic-filed.json");

export function filedRecord(repo) {
  return { tickets: [], ...readJson(filedFile(repo)) };
}

export function inboxEntries(dir) {
  const folder = join(dir, "inbox");
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => ({ name, text: readText(join(folder, name)) ?? "" }))
    .filter((entry) => !lineValue(entry.text, "Asked by")?.startsWith("agent "));
}

export function forecastIds(repo, count) {
  const logged = readLog(repo).map((entry) => ticketNumber(entry.id) ?? 0);
  const filed = filedRecord(repo).tickets.map((one) => one.number);
  const start = Math.max(0, ...ticketNumbers(join(repo, "tickets")), ...logged, ...filed) + 1;
  const key = projectKey(repo);
  return Array.from({ length: count }, (_, index) => `${key}-${start + index}`);
}

export function nextId(repo) {
  return forecastIds(repo, 1)[0];
}

export function titleOf(text, fallback) {
  return text.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? fallback;
}

export function lineValue(text, label) {
  const line = String(text ?? "").split("\n").map((raw) => raw.trim()).find((one) => one.startsWith(`${label}:`));
  return line?.slice(label.length + 1).trim();
}

const NAME_LIMIT = 100;

export function namedIn(ticket, label) {
  const value = lineValue(ticket, label);
  return value && !value.startsWith("<") && value.length <= NAME_LIMIT && !holdsKey(value) ? value : undefined;
}

export const unquoted = (text) => String(text ?? "").replace(/^[ \t]*(`{3,}|~{3,})[\s\S]*?^[ \t]*\1[ \t]*$/gm, (block) => block.replace(/[^\n]/g, " "));

export function section(text, heading) {
  const whole = String(text ?? "").replace(/\r\n?/g, "\n");
  const bare = unquoted(whole).split("\n");
  const start = bare.findIndex((line) => heading.test(line));
  if (start === -1) return undefined;
  const below = new RegExp(`^#{1,${bare[start].indexOf(" ")}} `);
  const end = bare.findIndex((line, at) => at > start && below.test(line));
  return whole.split("\n").slice(start + 1, end === -1 ? undefined : end).join("\n").trim();
}

export const said = (text, label) => [...unquoted(text).matchAll(new RegExp(`^[ \\t]*${label}:(.*)$`, "gim"))].map(([, value]) => value.trim().replace(/\.$/, "").toLowerCase());

export const changesRules = (text) => said(text, "Rule change").some((value) => !value.startsWith("no"));

export const askedByOthers = (text, owners) => said(text, "Asked by").some((value) => value !== "owner" && !(value.startsWith("issue ") && owners().includes(value.slice(6).trim())));

export const yesRoot = (dir) => join(dirname(dir), "yes");

export const constraints = (id) => `## Constraints\n- Do not edit gate or CI configuration.\n- Commit locally on the branch \`agent/${id}\`. Do not push.\n`;

const CHANGES = ["new", "improved", "fixed"];
const OLD_VERSIONS = { major: "new", minor: "new", fix: "fixed" };

export function changeOf(change, version) {
  const said = change?.toLowerCase();
  return CHANGES.includes(said) ? said : (OLD_VERSIONS[version?.toLowerCase()] ?? "improved");
}

export function ticketChange(text) {
  return changeOf(lineValue(text, "Change"), lineValue(text, "Version"));
}

export function firstSentence(text) {
  const flat = String(text ?? "").replace(/\s+/g, " ").trim();
  return flat.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? flat;
}

export function oneSentence(text) {
  const goal = String(text ?? "").split(/^##[ \t]+Goal[ \t]*$/m)[1]?.split(/^## /m)[0].trim();
  return lineValue(text, "In one sentence") || firstSentence(goal?.replace(/^[A-Z][A-Za-z]+(?:\s+on\s+\d{4}-\d{2}-\d{2})?:\s*/, ""));
}

export function dependsOn(text) {
  const line = text.match(/^Depends on:[ \t]*(.+)$/im)?.[1] ?? "";
  return line.split(/[\s,]+/).map((id) => id.replace(/[.;]$/, "")).filter((id) => ticketNumber(id) !== undefined);
}

export function needsFrom(text) {
  const said = [...text.matchAll(/^Needs from[ \t]+([^\s:]+)[ \t]*:[ \t]*(\S.*)$/gim)].map(([, id, need]) => [id, need.trim()]);
  return Object.fromEntries(said.filter(([id]) => ticketNumber(id) !== undefined));
}

export function notWaitingFor(text) {
  const said = [...text.matchAll(/^Not waiting for[ \t]+([^\s:,]+)(?:,[ \t]*covered by[ \t]+([^\s:]+))?[ \t]*:[ \t]*(\S.*)$/gim)];
  return said.map(([, on, by, reason]) => ({ on, by, reason: reason.trim() })).filter(({ on }) => ticketNumber(on) !== undefined);
}

export function addTo(text) {
  const id = text.match(/^Add to:[ \t]*(\S+)/im)?.[1]?.replace(/[.,;]$/, "");
  return id !== undefined && ticketNumber(id) !== undefined ? id : undefined;
}

export function previewPath(text) {
  return text.match(/^Preview:[ \t]*(\S+)/im)?.[1]?.replace(/[.,;]$/, "");
}

export function joinReason(repo, ticketsState, id) {
  if (isJudged(repo, id)) return "merged";
  if (ticketsState[id]?.status === "rejected" || existsSync(join(repo, "tickets/rejected", `${id}.md`))) return "rejected";
  if (ticketsState[id] !== undefined) return "started";
  if (!isQueued(repo, id)) return "not a ticket here";
  return undefined;
}

export function effortOf(text) {
  const word = text.match(/^Effort:(.*)$/im)?.[1].trim().replace(/\.$/, "");
  return word === undefined || word.startsWith("<") ? undefined : word.toLowerCase();
}

export function isHard(text) {
  return /^Hardness:[ \t]*hard[ \t]*\.?[ \t]*$/im.test(text);
}

const LEADING_MARKS = /^(?:[\s>#*_`+-]|\d+[.)]|\[[ xX]\])+/;
const TRAILING_MARKS = /(?<![\s*_`])[\s*_`]+$/;

const CLOSING_MARKS = /^[*_`]+(?=\s|$)/;

export function unmarked(line) {
  const lead = line.match(LEADING_MARKS)?.[0] ?? "";
  const rest = line.slice(lead.length).trimEnd();
  return /[*_`]/.test(lead) ? rest.replace(TRAILING_MARKS, "") : rest;
}

export const markedValue = (line) => line.slice(line.indexOf(":") + 1).replace(CLOSING_MARKS, "").trim();

export function markedValues(text, label) {
  const marked = new RegExp(`^(?:${label})[\\s*_\`]*:`, "i");
  return String(text ?? "").split("\n").map(unmarked).filter((line) => marked.test(line)).map(markedValue);
}

export const isSecurity = (text) => markedValues(text, "Security").some((value) => /^[*_~"'`\s]*yes(?![a-z0-9])/i.test(value));

export const DECIDED = "Decided by the architect";

export function architectChoices(text = "") {
  return text
    .split(/^## /m)
    .filter((section) => section.startsWith(`${DECIDED}\n`))
    .flatMap((section) => section.split(/^### The choice$/m)[1]?.split(/^### /m)[0].trim().replace(/\s+/g, " ") || []);
}

export function commitTicket(repo, id, text, subject) {
  const path = join("tickets/ready", `${id}.md`);
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, path), text);
  git(repo, "add", path);
  git(repo, "commit", "-m", subject);
}

export function isQueued(repo, id) {
  return existsSync(join(repo, "tickets/ready", `${id}.md`));
}

export function isJudged(repo, id) {
  return verdictPaths(id).some((path) => existsSync(join(repo, path))) || readLog(repo).some((entry) => entry.id === id);
}

export function fenced(text) {
  return `\`\`\`text\n${text.replaceAll("```", "'''")}\n\`\`\``;
}
