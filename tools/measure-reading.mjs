#!/usr/bin/env node
import { join, resolve } from "node:path";
import { projectFiles, sessionFiles, shareRead } from "../orchestrator/lib/reading.mjs";
import { readText } from "../orchestrator/lib/proc.mjs";

const [state, repo] = process.argv.slice(2);
if (!state || !repo) {
  console.error("usage: node tools/measure-reading.mjs <project state folder> <project checkout>");
  process.exit(1);
}

const project = projectFiles(resolve(repo));
const runs = (readText(join(state, "runs.jsonl")) ?? "").split("\n").filter(Boolean).map((line) => JSON.parse(line));
for (const run of runs) {
  const records = sessionFiles(run.session);
  if (records.length === 0) continue;
  const root = (readText(records[0]) ?? "").match(/"cwd":"([^"]+)"/)?.[1] ?? project.root;
  const { share, code, of, notes } = shareRead(records, { ...project, root }, 0);
  console.log(`${run.ticket} ${run.role}: ${share}% (${code} of ${of} lines), notes ${notes}`);
}
