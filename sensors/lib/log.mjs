import { basename, join } from "node:path";
import { gitKept, kept, refsKept } from "../../orchestrator/lib/kept.mjs";
import { git, gitBlobs, quietGit } from "../../orchestrator/lib/proc.mjs";
import { architectChoices, lineValue, namedIn, oneSentence, ticketChange, titleOf } from "./tickets.mjs";

export const LOG = "docs/ADR.md";
const PREAMBLE = "# Decision log\n\nWhat each merged ticket did, newest first.";
const HEADING = /^## (?=[^\s:]+: .+\n\nMerged: \d{4}-\d{2}-\d{2})/m;
const META = /^Merged: (\d{4}-\d{2}-\d{2})(?: · Short name: (.+?))?(?: · (Change|Version): (new|improved|fixed|major|minor|fix))?(?: · Pull request: #(\d+))?$/;

const MOVED = "achentic.recordsMoved";

export const hasMoved = (repo) => refsKept(repo, "records moved", () => quietGit(repo, "config", "--local", "--get", MOVED) === "true");

export function markMoved(repo) {
  git(repo, "config", "--local", MOVED, "true");
}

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

export const logBlocks = (text = "") => String(text).split(HEADING);

export function parseLog(text) {
  const [preamble, ...blocks] = logBlocks(text);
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

const REVIEWED = {
  PASS: "It passed its review.",
  "PASS+NOTES": "It passed its review, with minor notes.",
  OVERRIDE: "It was merged by hand, without a passing review.",
};

export function composeEntry({ id, ticket = "", verdict = "", date, pr }) {
  const title = titleOf(ticket, id);
  const sentence = oneSentence(ticket) || title;
  const shortName = lineValue(ticket, "Short name") || undefined;
  const decided = [...verdict.matchAll(/^DECIDED:[ \t]*(.+?)\s*$/gm)].map((match) => match[1]).slice(-3);
  const word = [...verdict.matchAll(/^VERDICT: (\S+)\s*$/gm)].at(-1)?.[1];
  if (decided.length === 0 && REVIEWED[word]) decided.push(REVIEWED[word]);
  const chosen = architectChoices(ticket).map((choice) => `The architect decided: ${choice}`);
  const more = ["Feature", "Removes feature"].flatMap((label) => (namedIn(ticket, label) ? [`${label}: ${namedIn(ticket, label)}`] : [])).join("\n");
  return { id, title, date, ...(shortName ? { shortName } : {}), change: ticketChange(ticket), pr, sentence, decided: [...chosen, ...decided], ...(more ? { more } : {}) };
}

const histories = new Map();
const closedTexts = new Map();

const ID = "([A-Z][A-Z0-9]*-\\d+|\\d+-[\\w-]+)";
const SQUASHED = new RegExp(`^${ID}: (.+) \\(#(\\d+)\\)$`);
const MERGED_HERE = new RegExp(`^(?:Merge agent/${ID}\\b|${ID}: the work files leave the branch$)`);

function closedBefore(repo, sha) {
  const still = new Set((quietGit(repo, "ls-tree", "--name-only", sha, "--", "tickets/ready/", "tickets/rejected/") ?? "").split("\n").map((path) => basename(path, ".md")));
  const out = quietGit(repo, "log", "--no-renames", "--name-status", "--format=%x00%H%x09%cI%x09%s", sha, "--", "tickets/ready", LOG) ?? "";
  const found = new Map();
  for (const block of out.split("\0").slice(1)) {
    const [head, ...changes] = block.split("\n");
    const [commit, at, ...rest] = head.split("\t");
    const subject = rest.join("\t");
    const logged = changes.some((change) => change.endsWith(`\t${LOG}`));
    for (const change of changes) {
      const id = change.match(/^D\ttickets\/ready\/([^/]+)\.md$/)?.[1];
      if (id && !found.has(id) && !still.has(id) && (logged || new RegExp(`^(?:${id}:|Merge agent/${id}\\b|Decision log:|\\S+ to \\S+: \\d+ tickets)`).test(subject))) found.set(id, { id, commit, at, subject });
    }
  }
  const named = quietGit(repo, "log", "-E", "--grep=\\(#[0-9]+\\)$", "--grep=^Merge agent/", "--grep=: the work files leave the branch$", "--format=%H%x09%cI%x09%s", sha) ?? "";
  for (const line of named.split("\n")) {
    const [commit, at, subject = ""] = line.split("\t");
    const id = (subject.match(SQUASHED) ?? subject.match(MERGED_HERE))?.slice(1).find(Boolean);
    if (id && !found.has(id) && !still.has(id)) found.set(id, { id, commit, at, subject });
  }
  return withTexts(repo, new Map([...found].sort(([, a], [, b]) => Date.parse(b.at) - Date.parse(a.at))));
}

function withTexts(repo, found) {
  const keyOf = ({ commit, id }) => `${repo}\n${commit}\n${id}`;
  const unread = [...found.values()].filter((one) => !closedTexts.has(keyOf(one)));
  const texts = gitBlobs(repo, unread.map(({ commit, id }) => `${commit}^:tickets/ready/${id}.md`));
  unread.forEach((one, index) => closedTexts.set(keyOf(one), texts[index]));
  for (const one of found.values()) one.text = closedTexts.get(keyOf(one));
  return found;
}

export function closedAt(repo, ref) {
  return gitKept(repo, `closed ${ref}`, () => {
    const sha = quietGit(repo, "rev-parse", "--verify", "-q", `${ref}^{commit}`);
    if (sha === undefined) return new Map();
    const key = `${repo}\n${sha}`;
    if (!histories.has(key)) histories.set(key, closedBefore(repo, sha));
    return histories.get(key);
  });
}

export function closedText(repo, ref, id) {
  return closedAt(repo, ref).get(id)?.text;
}

export function closedEntries(repo, ref) {
  return [...closedAt(repo, ref).values()].map(({ id, at, subject, text }) => {
    const [, , title, pr] = subject.match(SQUASHED) ?? [];
    const ticket = text ?? (title && `# ${title}\n`);
    return composeEntry({ id, ticket, date: at.slice(0, 10), pr: Number(pr ?? subject.match(/\(#(\d+)\)$/)?.[1]) || undefined });
  });
}

function joined(closed, logged) {
  const ids = new Set(logged.map((entry) => entry.id));
  return [...closed.filter((entry) => !ids.has(entry.id)), ...logged];
}

export function readLog(repo) {
  const logged = kept(join(repo, LOG), entriesIn) ?? [];
  return hasMoved(repo) ? joined(refsKept(repo, "closed entries", () => closedEntries(repo, "HEAD")), logged) : logged;
}

export function show(repo, ref, path) {
  return quietGit(repo, "show", `${ref}:${path}`);
}

export function logAt(repo, ref) {
  const logged = entriesIn(show(repo, ref, LOG));
  return hasMoved(repo) ? joined(closedEntries(repo, ref), logged) : logged;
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
  return ticketPaths(id).map((path) => show(repo, judged, path)).find((text) => text !== undefined) ?? (hasMoved(repo) ? closedText(repo, ref, id) : undefined);
}
