#!/usr/bin/env node
import { join, resolve } from "node:path";
import { projectFiles, sessionFiles, shareRead } from "../orchestrator/lib/reading.mjs";
import { jsonRows } from "../orchestrator/lib/jsonl.mjs";
import { readText } from "../orchestrator/lib/proc.mjs";

const [state, repo] = process.argv.slice(2);
if (!state || !repo) {
  console.error("usage: node tools/measure-reading.mjs <project state folder> <project checkout>");
  process.exit(1);
}

const project = projectFiles(resolve(repo));
const sessions = new Map(jsonRows(readText(join(state, "runs.jsonl"))).map((run) => [run.session, run]));
const roles = new Map();
for (const [session, { ticket, role }] of sessions) {
  const records = role === "wait-checker" ? [] : sessionFiles(session);
  if (records.length === 0) continue;
  const root = (readText(records[0]) ?? "").match(/"cwd":"([^"]+)"/)?.[1] ?? project.root;
  const { share, code, of, notes } = shareRead(records, { ...project, root }, 0);
  console.log(`${ticket} ${role}: ${share}% (${code} of ${of} lines), notes ${notes}`);
  roles.set(role, [...(roles.get(role) ?? []), { ticket, share, notes }]);
}

const middle = (values) => {
  const sorted = values.toSorted((a, b) => a - b);
  return Math.round(((sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2) * 10) / 10;
};
for (const [role, read] of roles) {
  const top = read.reduce((best, one) => (one.share > best.share ? one : best));
  console.log(`all ${role}: ${read.length} sessions, middle ${middle(read.map((one) => one.share))}%, highest ${top.share}% (${top.ticket}), middle notes ${middle(read.map((one) => one.notes))}`);
}
