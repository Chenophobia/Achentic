import { appendFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { redact } from "./keys.mjs";
import { jsonRows } from "./jsonl.mjs";
import { kept } from "./kept.mjs";
import { modelWords } from "./models.mjs";
import { isCode, projectFiles } from "./reading.mjs";
import { git } from "./proc.mjs";

const RECENT_TICKETS = 10;
const WHOLE_CODE = 0.5;
const REASON_CHARS = 1200;
const REASON_LINE_CHARS = 300;
const REASON_LINES = 12;
const FAILED = [/^(✖ (?!failing tests:)|not ok \d)/, /^\[[\w.-]+\] FAIL/];
const DURATION = / \([\d.]+ms\)$/;
const WORDS = ["what", "why", "proof", "result"];
const WORD_LINE = /^[ \t*>`-]*LOG-(WHAT|WHY|PROOF|RESULT)[ \t*]*:[ \t*]*(.*?)[ \t*]*$\n?/gim;
export const MISSING = "missing: the agent did not say";

const WORD_LINES = "LOG-WHAT: what you decided\nLOG-WHY: why\nLOG-PROOF: what proves it\nLOG-RESULT: the result";
export const LOG_ASK = `This ticket keeps a log that the owner reads. Before the last line your reply has to end with, add these four lines, each on one line, in plain words, one or two sentences in all, and if you had to read more of the code than you were pointed to, say why in LOG-WHY:\n${WORD_LINES}`;
export const LOG_AGAIN = `Your answer did not hold the four lines for the ticket's log. Do nothing else and reply with only these four lines, filled in:\n${WORD_LINES}`;

export function wordsIn(text) {
  const words = {};
  for (const [, key, value] of text.matchAll(WORD_LINE)) if (value !== "") words[key.toLowerCase()] = value;
  return { words, text: text.replace(WORD_LINE, "").trimEnd() };
}

export const complete = (words) => WORDS.every((word) => words[word] !== undefined);

const folder = (dir) => join(dir, "ticket-logs");
const fileOf = (dir, id) => join(folder(dir), `${id}.jsonl`);

const eventsIn = (file) => jsonRows(kept(file));

export function note(dir, id, event) {
  if (dir === undefined || id === undefined) return;
  try {
    mkdirSync(folder(dir), { recursive: true });
    const withoutKeys = (_, value) => (typeof value === "string" ? redact(value) : value);
    appendFileSync(fileOf(dir, id), `${JSON.stringify({ at: new Date().toISOString(), ...event }, withoutKeys)}\n`);
  } catch (error) {
    console.error(`ticket log not written: ${error.message}`);
  }
}

export function noteStart(dir, id, start) {
  const role = (agent) => agent.split(":")[0];
  try {
    const last = eventsIn(fileOf(dir, id)).findLast((event) => event.type === "start");
    if (last && role(last.agent) !== role(start.agent)) note(dir, id, { type: "switch", from: role(last.agent), to: role(start.agent) });
  } catch (error) {
    console.error(`ticket log not read: ${error.message}`);
  }
  note(dir, id, { type: "start", ...start });
}

function reasonIn(text) {
  const lines = text.split("\n").map((line) => line.trim().replace(DURATION, "")).filter(Boolean);
  const failed = FAILED.map((pattern) => lines.filter((line) => pattern.test(line))).find((found) => found.length > 0);
  const said = failed ? [...new Set([lines[0], ...failed])] : lines.slice(0, REASON_LINES);
  return said.map((line) => line.slice(0, REASON_LINE_CHARS)).join("\n").slice(0, REASON_CHARS);
}

export function noteNo(dir, id, who, reason) {
  note(dir, id, { type: "no", who, reason: reasonIn(redact(String(reason))) });
}

export function changeBetween(repo, ...range) {
  const rows = git(repo, "diff", "--numstat", "--no-renames", ...range).split("\n").filter(Boolean).map((row) => row.split("\t"));
  const code = rows.filter(([added, , path]) => added !== "-" && isCode(path));
  const sum = (column) => code.reduce((total, row) => total + Number(row[column]), 0);
  const files = [...projectFiles(repo).files.keys()].filter(isCode).length;
  const firstNotes = git(repo, "diff", "--name-only", "--diff-filter=A", ...range).split("\n").some((path) => /(^|\/)architecture\.md$/.test(path));
  return { added: sum(0), removed: sum(1), touched: code.length, files, firstNotes };
}

export function noteMerge(dir, id, by, repo, ...range) {
  let change = {};
  try {
    change = changeBetween(repo, ...range);
  } catch (error) {
    console.error(`ticket log: the merged change could not be counted: ${error.message}`);
  }
  note(dir, id, { type: "merge", by, ...change });
}

function fold(events) {
  const open = new Map();
  return events.flatMap((event) => {
    if (event.type === "pause") for (const line of open.values()) if (!line.done) Object.assign(line, { done: true, ok: false, what: "stopped before it ended" });
    if (event.type === "start") {
      const line = { ...event, type: "agent", done: false };
      open.set(event.run, line);
      return [line];
    }
    if (event.type !== "end") return [event];
    const { type, at, run, models, model, ...rest } = event;
    const line = open.get(run);
    if (line) Object.assign(line, rest, { done: true, endedAt: at, model: modelWords(models, line.model) ?? line.model });
    return [];
  });
}

function fromRuns(runs) {
  return runs.map((run) => ({
    type: "agent",
    at: run.at,
    agent: run.role === "verifier" ? "reviewer" : run.role,
    model: modelWords(run.models, run.model) ?? run.model,
    effort: run.effort,
    done: true,
    ok: run.ok,
    costUsd: run.costUsd,
    turns: run.turns,
    durationMs: run.wallMs,
    what: "not recorded, this ticket ran before the log",
  }));
}

export function readTicketLog(dir, id, runs = []) {
  const events = eventsIn(fileOf(dir, id));
  if (events.some((event) => event.type === "counted")) return [];
  const since = events[0]?.at;
  const earlier = runs.filter((run) => run.ticket === id && !(Date.parse(run.at) >= Date.parse(since)));
  return [...fromRuns(earlier), ...fold(events)];
}

const sharesIn = (events) => events.flatMap((event) => {
  if (event.type === "counted") return event.share === undefined ? [] : [event.share];
  return (event.type === "end" || event.type === "agent") && event.read ? [event.read.share] : [];
});

function leftOut(events) {
  const counted = events.findLast((event) => event.type === "counted");
  if (counted) return counted.leftOut;
  const merge = events.findLast((event) => event.type === "merge");
  if (merge?.firstNotes) return "it writes the first notes of the project";
  if (merge?.files > 1 && merge.touched > merge.files * WHOLE_CODE) return `it changes the whole code (${merge.touched} of ${merge.files} files)`;
  return undefined;
}

export function numbersOnly(dir, id) {
  const file = fileOf(dir, id);
  const events = eventsIn(file);
  if (events.every((event) => event.type === "counted")) return undefined;
  const shares = sharesIn(events);
  const left = { type: "counted", at: events.at(-1).at, share: shares.length > 0 ? Math.max(...shares) : undefined, leftOut: leftOut(events) };
  return { file, text: `${JSON.stringify(left)}\n` };
}

export function readingOf(dir) {
  let names = [];
  try {
    names = readdirSync(folder(dir));
  } catch {}
  const tickets = names.filter((name) => name.endsWith(".jsonl")).flatMap((name) => {
    const events = eventsIn(join(folder(dir), name));
    const shares = sharesIn(events);
    if (shares.length === 0) return [];
    return [{ id: name.slice(0, -6), at: events.at(-1).at, share: Math.max(...shares), leftOut: leftOut(events) }];
  });
  tickets.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const counted = tickets.filter((one) => !one.leftOut).slice(0, RECENT_TICKETS);
  const share = counted.length > 0 ? Math.round((counted.reduce((sum, one) => sum + one.share, 0) * 10) / counted.length) / 10 : undefined;
  return { share, counted: counted.length, out: tickets.filter((one) => one.leftOut).slice(0, RECENT_TICKETS) };
}

export const readLimit = (env) => Number(env.ACHENTIC_READ_LIMIT) || 30;

export function readingWarning(dir, limit) {
  const { share, counted } = readingOf(dir);
  return share > limit ? `agents read ${share}% of the code over the last ${counted} tickets, above ${limit}%` : undefined;
}

export function readingLines(dir, limit) {
  const { share, counted, out } = readingOf(dir);
  const said = share === undefined ? "reading: not measured yet" : `reading: agents read ${share}% of the code over the last ${counted} tickets (limit ${limit}%)`;
  const warning = readingWarning(dir, limit);
  return [said, ...(warning ? [`warning: ${warning}`] : []), ...out.map((one) => `left out of the reading share: ${one.id}, ${one.leftOut}`)];
}
