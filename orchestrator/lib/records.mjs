import { appendFileSync, existsSync, mkdirSync, readdirSync, rmSync, rmdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { outputFile } from "./models.mjs";
import { jsonLines, readJson, readText } from "./proc.mjs";

const SESSION = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOTED = "sessions.tsv";
const BY_SESSION = ["file-history", "session-env", "tasks"];

export function noteSession(home, ticket, sessionId) {
  mkdirSync(home, { recursive: true });
  appendFileSync(join(home, NOTED), `${ticket ?? "-"}\t${sessionId}\n`);
}

export function sessionsOf(home, ids, tickets = {}) {
  const noted = (readText(join(home, NOTED)) ?? "").split("\n").map((line) => line.split("\t"));
  const ran = jsonLines(join(home, "runs.jsonl")).map((run) => [run.ticket, run.session ?? readJson(outputFile(home, run))?.session_id]);
  const held = Object.entries(tickets).map(([ticket, entry]) => [ticket, entry.session]);
  const rows = [...noted, ...ran, ...held].filter(([, session]) => session);
  const shared = new Set(rows.filter(([ticket]) => !ids.has(ticket)).map(([, session]) => session));
  return [...new Set(rows.filter(([ticket, session]) => ids.has(ticket) && !shared.has(session)).map(([, session]) => session))];
}

function namesIn(folder) {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
}

export function recordPaths(claudeHome, sessionIds) {
  const wanted = sessionIds.filter((id) => SESSION.test(id));
  if (!claudeHome || wanted.length === 0) return [];
  const projects = join(claudeHome, "projects");
  const folders = namesIn(projects).map((slug) => ({ folder: join(projects, slug), names: new Set(namesIn(join(projects, slug))) }));
  const todos = namesIn(join(claudeHome, "todos"));
  return wanted.flatMap((id) => [
    ...folders.flatMap(({ folder, names }) => [`${id}.jsonl`, id].filter((name) => names.has(name)).map((name) => join(folder, name))),
    ...BY_SESSION.map((name) => join(claudeHome, name, id)),
    join(claudeHome, "debug", `${id}.txt`),
    ...todos.filter((name) => name.startsWith(`${id}-`)).map((name) => join(claudeHome, "todos", name)),
  ].filter((path) => existsSync(path)));
}

export function removeRecord(claudeHome, path) {
  rmSync(path, { recursive: true, force: true });
  const folder = dirname(path);
  if (dirname(folder) === join(claudeHome, "projects") && namesIn(folder).length === 0 && existsSync(folder)) rmdirSync(folder);
}
