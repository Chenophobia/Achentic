import { randomUUID } from "node:crypto";
import { existsSync, linkSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { addTo, askedByOthers, changesRules, isJudged, joinReason, oneSentence, section, ticketNumber, titleOf, unquoted, yesRoot } from "../../sensors/lib/tickets.mjs";
import { epicOf, isBreaking } from "./order.mjs";
import { quietGit, readJson, readText } from "./proc.mjs";

const STALE_MS = 30 * 60_000;

const SWITCH = /^[ \t]*(?:export[ \t]+)?ACHENTIC_ASK=["']?1["']?[ \t]*(?:#.*)?$/m;

export const asking = (dir) => process.env.ACHENTIC_ASK === "1" || SWITCH.test(readText(join(dirname(dir), "env")) ?? "");

const recordFile = (dir, name) => join(yesRoot(dir), basename(dir), `${name}.json`);

function draftOf(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  const draft = `${file}.${randomUUID()}`;
  writeFileSync(draft, `${JSON.stringify(data)}\n`);
  return draft;
}

const replace = (file, data) => renameSync(draftOf(file, data), file);

function once(file, data) {
  const draft = draftOf(file, data);
  try {
    linkSync(draft, file);
    return true;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    return false;
  } finally {
    rmSync(draft, { force: true });
  }
}

export const answerTo = (dir, subject) => readJson(recordFile(dir, subject));
export const record = (dir, subject, answer) => once(recordFile(dir, subject), answer);
export const closeForGood = (dir, id) => record(dir, `no-${id}`, { at: new Date().toISOString() });
export const saidNo = (dir, id) => existsSync(recordFile(dir, `no-${id}`));

export function ownersOf(repo) {
  const origin = quietGit(repo, "config", "--get", "remote.origin.url")?.match(/github\.com[:/]([^/]+)\//)?.[1];
  return (process.env.ACHENTIC_OWNER_LOGIN || origin || "").toLowerCase().split(",").map((login) => login.trim()).filter(Boolean);
}

export const notTheOwners = (repo, text) => askedByOthers(text, () => ownersOf(repo));

function readyIds(repo) {
  const dir = join(repo, "tickets/ready");
  return existsSync(dir) ? readdirSync(dir).filter((name) => ticketNumber(name) !== undefined).map((name) => basename(name, ".md")) : [];
}

const readyTexts = (repo) => new Map(readyIds(repo).map((id) => [id, readText(join(repo, "tickets/ready", `${id}.md`)) ?? ""]));

const approvedBefore = (dir) => readJson(recordFile(dir, "before")) ?? [];

export function noteWaiting(dir, repo) {
  if (asking(dir)) return;
  const file = recordFile(dir, "before");
  const ready = readyIds(repo);
  if (JSON.stringify(readJson(file)) !== JSON.stringify(ready)) replace(file, ready);
}

function reasonOf(repo, text) {
  const rules = changesRules(text);
  if (isBreaking(text) && !rules) return undefined;
  if (epicOf(text)) return "massive";
  if (rules) return "rule";
  return notTheOwners(repo, text) ? "not-asked" : undefined;
}

const epicSubject = (epic) => `epic-${epic}`;
const names = (answer, id) => answer.tickets === undefined || answer.tickets.includes(id);

function subjectFor(dir, id, text, why) {
  const own = `${why}-${id}`;
  if (why !== "massive") return own;
  const subject = epicSubject(epicOf(text));
  const answer = answerTo(dir, subject);
  return answer === undefined || names(answer, id) ? subject : own;
}

function asksOf(dir, repo, id, text) {
  const [foreman, checker] = ["Foreman says", "Checker says"].map((who) => section(text, new RegExp(`^## ${who}\\b`)));
  const asks = foreman && checker ? [{ why: "disagreement", subject: `disagreement-${id}`, views: { foreman, checker } }] : [];
  const why = reasonOf(repo, text);
  return why === undefined ? asks : [...asks, { why, subject: subjectFor(dir, id, text, why) }];
}

export function waitsForYes(dir, repo, id, text) {
  if (!asking(dir) || approvedBefore(dir).includes(id)) return undefined;
  const open = asksOf(dir, repo, id, text)
    .map((ask) => ({ ...ask, answer: answerTo(dir, ask.subject) }))
    .filter((ask) => ask.answer?.answer !== "yes" || (ask.why === "disagreement" && ask.answer.pick === undefined));
  return open.length === 0 ? undefined : open;
}

export const yesHold = (dir, repo, states, id, text) => (states[id] === undefined && waitsForYes(dir, repo, id, text) ? "Waits for your yes" : undefined);

export function withApproval(dir, repo, id, text) {
  if (!asking(dir) || /^Approved:/m.test(unquoted(text))) return undefined;
  const answers = asksOf(dir, repo, id, text).map(({ subject }) => answerTo(dir, subject)).filter((answer) => answer?.answer === "yes" && names(answer, id));
  if (answers.length === 0) return undefined;
  const pick = answers.find((answer) => answer.pick)?.pick;
  const decided = pick ? `\n\n## Decided by you\n\nYou picked the ${pick}'s view. Where it differs from the rest of this ticket, it counts.` : "";
  return `${text.trimEnd()}\n\nApproved: ${answers[0].at}${decided}\n`;
}

export const ownerBrief = (text) => section(text, /^## Brief\b/) || oneSentence(text) || titleOf(text, "");

const listed = (body) => [...String(body ?? "").matchAll(/^\s*(?:[-*]|\d+\.)\s+([\w-]+)/gm)].map(([, id]) => id).filter((id) => ticketNumber(id) !== undefined);

export function epicsOf(repo, states) {
  const ready = readyTexts(repo);
  const dir = join(repo, "tickets/epics");
  const filed = existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(".md")).map((name) => basename(name, ".md")) : [];
  const named = [...ready.values()].map(epicOf).filter(Boolean);
  const gone = (id) => states[id]?.status === "rejected" || existsSync(join(repo, "tickets/rejected", `${id}.md`));
  return [...new Set([...filed, ...named])].map((id) => {
    const text = readText(join(dir, `${id}.md`)) ?? "";
    const carrying = [...ready].filter(([, ticket]) => epicOf(ticket) === id).map(([ticket]) => ticket);
    const tickets = [...new Set([...listed(section(text, /^## Tickets\b/)), ...carrying])].filter((ticket) => !gone(ticket));
    const done = tickets.filter((ticket) => states[ticket]?.status === "merged" || isJudged(repo, ticket)).length;
    return { id, title: titleOf(text, id), brief: ownerBrief(text), tickets, done, total: tickets.length };
  });
}

export function classified(dir, repo, states, entry) {
  const target = addTo(entry.text);
  if (target === undefined) return { ...entry, kind: "idea" };
  const reason = joinReason(repo, states, target) ?? (asking(dir) && notTheOwners(repo, entry.text) ? "its own yes" : undefined);
  return reason === undefined ? { ...entry, kind: "addition", target } : { ...entry, kind: "idea", target, reason };
}

const answersFile = (dir, subject) => recordFile(dir, `answers-${subject}`);

export const answersOf = (dir, subject) => readJson(answersFile(dir, subject)) ?? [];

const slot = (dir, subject, at) => recordFile(dir, `question-${subject}-${at}`);

export const openQuestionOf = (dir, subject) => readJson(slot(dir, subject, answersOf(dir, subject).length));

export const closeQuestion = (dir, subject, answer) => replace(answersFile(dir, subject), [...answersOf(dir, subject), answer]);

export function openQuestion(dir, subject, asked) {
  const held = openQuestionOf(dir, subject);
  if (held && Date.now() - Date.parse(held.at) > STALE_MS) closeQuestion(dir, subject, { question: held.question, answer: "Claude gave no answer.", at: held.at });
  return once(slot(dir, subject, answersOf(dir, subject).length), { ...asked, at: new Date().toISOString() });
}
