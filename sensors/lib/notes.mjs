import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { clearAlert, writeAlert } from "../../orchestrator/lib/alertfiles.mjs";
import { holdsKey } from "./keys.mjs";
import { LOG, hasMoved, parseLog } from "./log.mjs";
import { lineValue } from "./tickets.mjs";
import { readJson } from "../../orchestrator/lib/proc.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "notes-io.mjs");
const PERMISSION = "open System Settings > Privacy & Security > Files & Folders and allow node to use removable volumes";
const AWAY = {
  silent: ["The notes folder does not answer", `macOS may be asking whether Achentic may use that disk. On this computer, answer the question on the screen, or ${PERMISSION}.`],
  unreadable: ["The notes folder cannot be read", `Connect its disk. If macOS refused access, ${PERMISSION}. New tickets and releases wait until it is back. After a change of ACHENTIC_NOTES, restart the services.`],
  unset: ["The notes folder is not set", "A project's records have moved, but ACHENTIC_NOTES is empty. Set it in ~/.achentic/env on this computer."],
};
const MISSING = ["The notes of a project are missing", "Its decisions.md is not in the notes folder. Restore it from the folder's history, which is in the .git folder beside it. Its new tickets and releases wait."];
const SAVE_LIMITS = 6;
const NAME_LIMIT = 100;
const READ_EVERY_MS = 15_000;
const FIRST_LOOK_MS = 2_000;

export const notesRoot = () => process.env.ACHENTIC_NOTES?.trim() || undefined;
function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return { away: "unreadable" };
  }
}

export function ask(home, request) {
  const root = notesRoot();
  if (root === undefined) return Promise.resolve({ away: "unset" });
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT], { stdio: ["pipe", "pipe", "ignore"], detached: true });
    let out = "";
    const timer = setTimeout(() => {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {}
      child.stdin.destroy();
      child.stdout.destroy();
      child.unref();
      resolve({ away: "silent" });
    }, (Number(process.env.ACHENTIC_NOTES_LIMIT_MS) || 10_000) * (request.op === "save" ? SAVE_LIMITS : 1));
    const settle = (answer) => {
      clearTimeout(timer);
      resolve(answer);
    };
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      out += chunk;
    });
    child.stdin.on("error", () => {});
    child.on("error", () => settle({ away: "unreadable" }));
    child.on("close", () => settle(parsed(out)));
    child.stdin.end(JSON.stringify({ ...request, root, project: basename(home) }));
  });
}

function told(state, home, away) {
  const own = `${basename(home)}-notes-missing`;
  if (away === "missing") writeAlert(state, own, ...MISSING);
  else if (away) writeAlert(state, "notes-folder", ...AWAY[away]);
  else clearAlert(state, own);
  if (!away || away === "missing") clearAlert(state, "notes-folder");
  return away;
}

export async function lookAtNotes(home, state) {
  return told(state, home, (await ask(home, { op: "look" })).away);
}

export async function notesAway(config, state) {
  if (!hasMoved(config.repo)) return undefined;
  const away = await lookAtNotes(config.home, state);
  if (away) return away;
  return existsSync(join(config.repo, LOG)) ? `${LOG} has not left ${config.base} yet` : undefined;
}

const outbox = (home) => join(home, "notes-outbox");
const itemFile = (home, name) => join(outbox(home), `${name}.json`);

export function queueRecord(home, name, item) {
  mkdirSync(outbox(home), { recursive: true });
  const file = itemFile(home, name);
  writeFileSync(`${file}.tmp`, JSON.stringify(item));
  renameSync(`${file}.tmp`, file);
}

export function queuedRecord(home, name) {
  return home === undefined ? undefined : readJson(itemFile(home, name));
}

export function queuedNames(home) {
  if (home === undefined || !existsSync(outbox(home))) return [];
  return readdirSync(outbox(home)).filter((name) => name.endsWith(".json")).sort().map((name) => name.slice(0, -5));
}

export function waitingRecords(home) {
  const tickets = readJson(join(home, "state.json"))?.tickets;
  return queuedNames(home).filter((name) => {
    const item = queuedRecord(home, name);
    const of = item?.later ?? (item?.entry === undefined ? undefined : name);
    return of === undefined || tickets?.[of]?.status === "merged";
  });
}

export function dropRecord(home, name) {
  if (home !== undefined) rmSync(itemFile(home, name), { force: true });
}

export const fileName = (text) => text.replace(/[^\p{L}\p{N}_-]+/gu, "-");

export function namedIn(ticket, label) {
  const value = lineValue(ticket, label);
  return value && value.length <= NAME_LIMIT && !holdsKey(value) ? value : undefined;
}

export function ticketNote({ entry, ticket, epic }) {
  const { id, title } = entry;
  const named = (label, dir, value = namedIn(ticket, label)) => value && { label, name: value, path: `${dir}/${fileName(value)}.md` };
  const related = [named("Epic", "epics"), named("Feature", "features")].filter(Boolean);
  const links = (from) => related.map((one) => `${one.label}: [${one.name}](${from}${one.path})`);
  const decision = `Decision: [${title}](../decisions.md#${encodeURIComponent(`${id}: ${title}`)})`;
  const own = ticket ? [`Ticket: [${id}](tickets/${id}.md)`] : [];
  return {
    entry: { ...entry, more: [entry.more?.split(/(?:^|\n\n)Ticket: \[/)[0], [...own, ...links("")].join(" · ")].filter(Boolean).join("\n\n") },
    note: ticket && { [`tickets/${id}.md`]: `${ticket.trimEnd()}\n\n## Links\n\n${[decision, ...links("../")].map((line) => `- ${line}`).join("\n")}\n` },
    stubs: Object.fromEntries(related.map((one) => [one.path, one.label === "Epic" && epic ? epic : `# ${one.name}\n`])),
  };
}

function saving(home, item) {
  if (item.later !== undefined) return { draft: item.later, message: `${basename(home)} ${item.later}: notes written later` };
  if (item.entry === undefined) return item;
  const { entry, note, stubs } = ticketNote(item);
  return { entries: [entry], draft: entry.id, files: note, create: stubs, message: `${basename(home)} ${entry.id}: finished` };
}

let delivering = Promise.resolve();

async function deliverNow(home, state, ready, writeAgain) {
  const refused = [];
  const failed = [];
  for (const name of queuedNames(home)) {
    let item = queuedRecord(home, name);
    if (item === undefined || !ready(name, item)) continue;
    if (item.later !== undefined && !item.written) {
      if (!(await writeAgain(item))) continue;
      item = { ...item, written: true };
      queueRecord(home, name, item);
    }
    const save = (more) => ask(home, { op: "save", ...saving(home, item), ...more });
    let answer = await save();
    if (answer.clash) {
      const settled = await writeAgain(item, answer.clash);
      if (!settled) continue;
      answer = await save(settled);
    }
    if (answer.away) return told(state, home, answer.away);
    if (answer.refused) refused.push(`looks like it holds a key: ${answer.refused}`);
    else if (answer.failed) failed.push(`could not be written: ${name}`);
    else if (answer.saved && JSON.stringify(queuedRecord(home, name)) === JSON.stringify(item)) dropRecord(home, name);
  }
  const key = `${basename(home)}-notes-unsaved`;
  const unsaved = [...refused, ...failed];
  if (unsaved.length > 0) writeAlert(state, key, "A record was not saved to the notes folder", unsaved.join("\n"));
  else if (queuedNames(home).length === 0) clearAlert(state, key);
  return undefined;
}

export function deliver(home, state, ready, writeAgain) {
  if (home === undefined) return Promise.resolve(undefined);
  delivering = delivering.then(() => deliverNow(home, state, ready, writeAgain), () => deliverNow(home, state, ready, writeAgain));
  return delivering;
}

export async function notedEntries(home) {
  const answer = await ask(home, { op: "read" });
  return new Map(parseLog(answer.log).entries.map((entry) => [entry.id, entry]));
}

const snapshots = new Map();

export const snapshot = (home) => snapshots.get(home)?.value;

export async function refreshNotes({ repo, dir: home }, everyMs = READ_EVERY_MS) {
  if (!hasMoved(repo)) return;
  const held = snapshots.get(home) ?? {};
  snapshots.set(home, held);
  if (held.pending === undefined && (held.at === undefined || Date.now() - held.at >= everyMs)) {
    held.pending = ask(home, { op: "read" }).then((answer) => {
      held.at = Date.now();
      held.pending = undefined;
      told({ dir: home, log: () => {} }, home, answer.away);
      if (!answer.away) held.value = { entries: parseLog(answer.log).entries, tickets: answer.tickets };
    });
  }
  if (held.at === undefined) await Promise.race([held.pending, new Promise((resolve) => setTimeout(resolve, FIRST_LOOK_MS).unref())]);
}
