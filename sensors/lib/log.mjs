import { join } from "node:path";
import { kept } from "../../orchestrator/lib/kept.mjs";
import { quietGit } from "../../orchestrator/lib/proc.mjs";

export const LOG = "docs/ADR.md";
const PREAMBLE = "# Decision log\n\nWhat each merged ticket did, newest first.";
const HEADING = /^## (?=[^\s:]+: .+\n\nMerged: \d{4}-\d{2}-\d{2})/m;
const META = /^Merged: (\d{4}-\d{2}-\d{2})(?: · Short name: (.+?))?(?: · (Change|Version): (new|improved|fixed|major|minor|fix))?(?: · Pull request: #(\d+))?$/;

export const VERDICT_FILE = /^docs\/work\/([^/]+)\/4-test\/verdict\.md$/;

export function workDir(id) {
  return `docs/work/${id}`;
}

export function ticketPaths(id) {
  return [`tickets/ready/${id}.md`, `${workDir(id)}/1-plan/ticket.md`];
}

export function verdictPaths(id) {
  return [`${workDir(id)}/4-test/verdict.md`, `docs/verdicts/verdict-${id}.md`];
}

function parseEntry(block) {
  const [heading, , meta, , sentence, ...rest] = block.split("\n");
  const at = heading.indexOf(": ");
  const [, date, shortName, key, said, pr] = meta.match(META) ?? [];
  const start = rest[0] === "" ? 1 : 0;
  const stop = rest.findIndex((line, index) => index >= start && !line.startsWith("- "));
  const end = stop === -1 ? rest.length : stop;
  const more = rest.slice(end).join("\n").trim();
  return {
    id: heading.slice(0, at),
    title: heading.slice(at + 2),
    date,
    ...(shortName ? { shortName } : {}),
    ...(key ? { [key.toLowerCase()]: said } : {}),
    pr: pr === undefined ? undefined : Number(pr),
    sentence,
    decided: rest.slice(start, end).map((line) => line.slice(2)),
    ...(more ? { more } : {}),
  };
}

export function parseLog(text = "") {
  const [preamble, ...blocks] = String(text).split(HEADING);
  return { preamble: preamble.trimEnd() || PREAMBLE, entries: blocks.map(parseEntry) };
}

function formatEntry({ id, title, date, shortName, change, version, pr, sentence, decided, more }) {
  const meta = [`Merged: ${date}`, shortName && `Short name: ${shortName}`, change && `Change: ${change}`, version && `Version: ${version}`, pr && `Pull request: #${pr}`].filter(Boolean).join(" · ");
  const lines = [`## ${id}: ${title}`, "", meta, "", sentence];
  if (decided.length > 0) lines.push("", ...decided.map((line) => `- ${line}`));
  if (more) lines.push("", more);
  return lines.join("\n");
}

function formatLog(preamble, entries) {
  const newestFirst = [...entries].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return `${[preamble, ...newestFirst.map(formatEntry)].join("\n\n")}\n`;
}

export function withEntries(text, added) {
  const { preamble, entries } = parseLog(text);
  const ids = new Set(added.map((entry) => entry.id));
  return formatLog(preamble, [...added, ...entries.filter((entry) => !ids.has(entry.id))]);
}

export function withoutEntry(text, id) {
  const { preamble, entries } = parseLog(text);
  const left = entries.filter((entry) => entry.id !== id);
  return left.length === 0 && preamble === PREAMBLE ? undefined : formatLog(preamble, left);
}

export function unionLog(newer, older) {
  const { preamble, entries } = parseLog(older);
  const incoming = parseLog(newer).entries;
  const updated = new Map(incoming.map((entry) => [entry.id, entry]));
  const known = new Set(entries.map((entry) => entry.id));
  return formatLog(preamble, [...incoming.filter((entry) => !known.has(entry.id)), ...entries.map((entry) => updated.get(entry.id) ?? entry)]);
}

const entriesIn = (text) => parseLog(text).entries;

export function readLog(repo) {
  return kept(join(repo, LOG), entriesIn) ?? [];
}

export function show(repo, ref, path) {
  return quietGit(repo, "show", `${ref}:${path}`);
}

export function logAt(repo, ref) {
  return parseLog(show(repo, ref, LOG)).entries;
}

export function judgedRef(repo, ref, id) {
  if (verdictPaths(id).some((path) => show(repo, ref, path) !== undefined)) return ref;
  for (const path of verdictPaths(id)) {
    const removed = quietGit(repo, "log", "-1", "--full-history", "--diff-filter=D", "--format=%H", ref, "--", path);
    if (removed) return `${removed}^`;
  }
  return ref;
}

export function ticketTextAt(repo, ref, id) {
  const judged = judgedRef(repo, ref, id);
  const text = ticketPaths(id).map((path) => show(repo, judged, path)).find((found) => found !== undefined);
  if (text !== undefined) return text;
  const [filed] = ticketPaths(id);
  const removed = quietGit(repo, "log", "-1", "--full-history", "--diff-filter=D", "--format=%H", ref, "--", filed);
  return removed ? show(repo, `${removed}^`, filed) : undefined;
}
