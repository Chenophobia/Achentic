import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { portEnv, readJson, readText, run, tail } from "./proc.mjs";
import { hasMoved } from "../../sensors/lib/log.mjs";
import { ask, fileName, notesRoot } from "../../sensors/lib/notes.mjs";
import { lineValue } from "../../sensors/lib/tickets.mjs";

export const STANDARD = "scripts/docs-standard.json";
export const CHECK = "scripts/check-docs.mjs";
export const RULES = join(dirname(fileURLToPath(import.meta.url)), "../rules.md");

const NOTE = /^(?:(?:features|reference)\/|architecture\.md|runbook\.md)/;
const ITEM = /^\s*(?:[-*]|\d+\.)\s+(.+)$/gm;
const NAMED = [/\]\(([^)\s]+)\)/, /`([^`]+)`/, /([\w@./-]*(?:\/[\w@.-]*[\w@-]|\.(?:md|[cm]?[jt]sx?|json|sh|swift|py|css|html)))/];

export const pagesShape = (repo) => readJson(join(repo, STANDARD))?.notes !== undefined;

export function projectNotes(config) {
  const root = notesRoot();
  return root !== undefined && config.home !== undefined && hasMoved(config.repo) ? join(root, basename(config.home)) : undefined;
}

export async function notesCopy(config) {
  if (projectNotes(config) === undefined) return undefined;
  const folder = join(config.home, "notes-copy");
  await ask(config.home, { op: "copy", to: folder });
  return existsSync(folder) ? folder : undefined;
}

function wanted(ticket) {
  const section = ticket.split(/^##[ \t]+Read first[ \t]*$/m)[1]?.split(/^## /m)[0] ?? "";
  const listed = [...section.matchAll(ITEM)].flatMap(([, line]) => NAMED.map((form) => line.match(form)?.[1]).find((path) => path !== undefined) ?? []);
  if (listed.length > 0) return listed;
  const feature = lineValue(ticket, "Feature");
  return feature ? [`features/${fileName(feature)}.md`] : [];
}

export function reading(config, folder) {
  const ticket = readText(join(config.repo, "tickets/ready", `${config.ticket}.md`)) ?? "";
  const paths = ["architecture.md", ...wanted(ticket)].map((path) => (NOTE.test(path) ? join(folder, path) : path));
  return `The notes of this project are in ${folder}. Before you read code, read the map and then these, where they exist: ${[...new Set(paths)].join(", ")}. Read more only when a correct result needs it.`;
}

export function leaveNote(state, id, title, body, at = new Date()) {
  const folder = join(state.dir, "inbox");
  mkdirSync(folder, { recursive: true });
  let number = 1;
  while (existsSync(join(folder, `${id}-pages-${number}.md`))) number += 1;
  writeFileSync(join(folder, `${id}-pages-${number}.md`), `Asked by: agent ${id}\nSeen: ${at.toISOString()}\n\n# ${title}\n\n${body}\n`);
  state.log(`${id}: left a note, ${title}`);
}

export async function pageCheck(config, args = []) {
  const outcome = await run("node", [CHECK, ...args], { cwd: config.repo, timeoutMs: config.gatesTimeoutMs, env: portEnv(config) });
  const output = `${outcome.stdout}${outcome.stderr}`;
  const passed = outcome.code === 0 && !outcome.timedOut;
  const failure = passed ? undefined : `node ${CHECK} ${outcome.timedOut ? "timed out" : `exited ${outcome.code}`}:\n${tail(output, 60)}`;
  return { output, code: outcome.code, failure };
}
