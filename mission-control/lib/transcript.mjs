import { closeSync, existsSync, openSync, readSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { perTurn } from "../../orchestrator/lib/kept.mjs";
import { isModel } from "../../orchestrator/lib/models.mjs";
import { readJson } from "../../orchestrator/lib/proc.mjs";

const SKILL_FILE = /\/(skills|playbooks)\/([^/]+?)(?:\/SKILL)?\.md$/;
const RECENT_MS = 10 * 60_000;
const SEEN_BYTES = 64;
const followed = new Map();
const views = new Map();

export function short(text, limit = 90) {
  const flat = String(text ?? "").replace(/\s+/g, " ").trim();
  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
}

function describe(use) {
  const input = use.input ?? {};
  if (use.name === "Bash") return short(input.command);
  if (use.name === "Agent" || use.name === "Task") return short(input.description);
  if (use.name === "Skill") return short(input.skill);
  return short(input.file_path ?? input.pattern ?? input.query ?? input.url ?? "");
}

function fresh() {
  return { startedAt: undefined, endedAt: undefined, opening: undefined, models: new Set(), tools: {}, skills: new Set(), edited: new Set(), commands: [], asked: [], skillUses: [], answered: new Set(), useLines: [], saidLines: [], last: undefined };
}

function promptOf(content) {
  if (typeof content === "string") return content;
  const text = Array.isArray(content) ? content.find((block) => block.type === "text")?.text : undefined;
  return text || undefined;
}

function addUse(digest, use) {
  digest.tools[use.name] = (digest.tools[use.name] ?? 0) + 1;
  if (use.name === "Skill" && use.input?.skill) digest.skills.add(String(use.input.skill));
  const match = use.name === "Read" ? String(use.input?.file_path ?? "").match(SKILL_FILE) : null;
  if (match) digest.skills.add(match[1] === "playbooks" ? `playbook: ${match[2]}` : match[2]);
  if (use.name === "Edit" || use.name === "Write") digest.edited.add(String(use.input?.file_path ?? ""));
  if (use.name === "Bash") digest.commands.push({ at: use.at, text: describe(use) });
  if (use.name === "Agent" || use.name === "Task") digest.asked.push(use);
  if (use.name === "Skill") digest.skillUses.push(use);
  digest.useLines.push({ at: use.at, text: short(`${use.name} ${describe(use)}`.trim(), 160) });
  digest.last = { at: use.at, tool: use.name, text: describe(use) };
}

function addSaid(digest, at, content) {
  const block = content.find((item) => item.type === "text" && String(item.text ?? "").trim() !== "");
  const firstLine = block && String(block.text).split("\n").map((line) => line.trim()).find((line) => line !== "");
  if (firstLine) digest.saidLines.push({ at, text: short(firstLine, 160) });
}

function addRow(digest, row) {
  const at = row.timestamp;
  if (at && (digest.startedAt === undefined || String(at) < String(digest.startedAt))) digest.startedAt = at;
  if (at && (digest.endedAt === undefined || String(at) > String(digest.endedAt))) digest.endedAt = at;
  if (isModel(row.message?.model)) digest.models.add(row.message.model);
  const content = row.message?.content;
  if (row.type === "user") digest.opening ??= promptOf(content);
  if (!Array.isArray(content)) return;
  if (row.type === "assistant") {
    for (const block of content) if (block.type === "tool_use") addUse(digest, { ...block, at });
    addSaid(digest, at, content);
  }
  if (row.type === "user") for (const block of content) if (block.type === "tool_result" && block.tool_use_id) digest.answered.add(block.tool_use_id);
}

function addLine(digest, line) {
  if (line === "") return true;
  try {
    addRow(digest, JSON.parse(line));
    return true;
  } catch {
    return false;
  }
}

function bytesOf(file, from, to) {
  const buffer = Buffer.alloc(to - from);
  const handle = openSync(file, "r");
  try {
    let done = 0;
    while (done < buffer.length) {
      const got = readSync(handle, buffer, done, buffer.length - done, from + done);
      if (got === 0) break;
      done += got;
    }
    return buffer.subarray(0, done);
  } finally {
    closeSync(handle);
  }
}

function added(file, stat, before) {
  if (before === undefined || before.ino !== stat.ino || stat.size <= before.size) return undefined;
  const bytes = bytesOf(file, before.offset - before.seen.length, stat.size);
  return bytes.subarray(0, before.seen.length).equals(before.seen) ? bytes : undefined;
}

function follow(file) {
  const stat = statSync(file);
  const before = followed.get(file);
  if (before?.ino === stat.ino && before.size === stat.size && before.mtimeMs === stat.mtimeMs) return before;
  const grown = added(file, stat, before);
  const bytes = grown ?? bytesOf(file, 0, stat.size);
  const digest = grown ? before.digest : fresh();
  const from = grown ? before.seen.length : 0;
  const whole = Math.max(from, bytes.lastIndexOf("\n") + 1);
  for (const line of bytes.toString("utf8", from, whole).split("\n")) addLine(digest, line);
  const rest = bytes.toString("utf8", whole);
  const taken = rest !== "" && addLine(digest, rest) ? bytes.length : whole;
  const offset = (grown ? before.offset - from : 0) + taken;
  const seen = Buffer.from(bytes.subarray(Math.max(0, taken - SEEN_BYTES), taken));
  const now = { ino: stat.ino, size: stat.size, mtimeMs: stat.mtimeMs, offset, seen, digest, mark: `${file}:${stat.mtimeMs}:${stat.size}` };
  followed.set(file, now);
  return now;
}

function summarise(digest, root) {
  const opening = (digest.opening ?? "").slice(0, 600);
  const command = opening.match(/<command-name>\/?([\w:-]+)/)?.[1] ?? opening.match(/(?:^|\s)\/([a-z][\w-]*:[\w-]+)/)?.[1];
  return {
    startedAt: digest.startedAt,
    endedAt: digest.endedAt,
    models: [...digest.models],
    tools: { ...digest.tools },
    skills: [...new Set([...(command ? [command] : []), ...digest.skills])],
    files: [...digest.edited].map((path) => (root && path.startsWith(root) ? path.slice(root.length + 1) : path)),
    commands: [...digest.commands],
    last: digest.last,
  };
}

function subagentFiles(dir) {
  const folder = join(dir, "subagents");
  return existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(".jsonl")).sort().map((name) => join(folder, name)) : [];
}

function metaOf(file) {
  return readJson(file.replace(/\.jsonl$/, ".meta.json")) ?? {};
}

function subagents(main, helpers, root) {
  const ran = helpers.map(({ file, digest }) => {
    const meta = metaOf(file);
    return { ...summarise(digest, root), description: meta.description, kind: meta.agentType };
  });
  ran.sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)));
  const taken = new Set();
  const asked = main.asked.map((use, index) => {
    const match = ran.find((item) => item.description === use.input?.description) ?? ran[index] ?? {};
    taken.add(match);
    return {
      description: short(use.input?.description, 120),
      kind: use.input?.subagent_type ?? match.kind ?? "agent",
      askedModel: use.input?.model,
      models: match.models ?? [],
      tools: match.tools ?? {},
      skills: match.skills ?? [],
      files: match.files ?? [],
      startedAt: match.startedAt ?? use.at,
      endedAt: match.endedAt,
      last: match.last,
      done: use.id === undefined ? undefined : main.answered.has(use.id),
    };
  });
  const running = main.skillUses.filter((use) => !main.answered.has(use.id));
  const spare = running.length > 0 ? ran.filter((item) => !taken.has(item)).slice(-running.length) : [];
  const forked = spare.map((item, index) => ({ ...item, description: short(running[index].input?.skill, 120), kind: "skill", done: false }));
  return [...asked, ...forked];
}

function namesIn(folder) {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
}

function sessionIndex(claudeHome) {
  return perTurn(`sessions ${claudeHome}`, () => {
    const found = new Map();
    for (const name of namesIn(join(claudeHome, "projects"))) {
      const dir = join(claudeHome, "projects", name);
      for (const entry of namesIn(dir)) if (entry.endsWith(".jsonl") && !found.has(entry)) found.set(entry, dir);
    }
    return found;
  });
}

function sessionDir(claudeHome, sessionId) {
  return sessionId ? sessionIndex(claudeHome).get(`${sessionId}.jsonl`) : undefined;
}

export function activity(claudeHome, sessionId, root) {
  const dir = sessionDir(claudeHome, sessionId);
  if (dir === undefined) return undefined;
  const file = join(dir, `${sessionId}.jsonl`);
  try {
    const main = follow(file);
    const helpers = subagentFiles(join(dir, sessionId)).map((helper) => ({ file: helper, ...follow(helper) }));
    const mark = [main, ...helpers].map((one) => one.mark).join("|");
    const view = views.get(file);
    if (view?.mark === mark && view.root === root) return view.value;
    const value = { ...summarise(main.digest, root), subagents: subagents(main.digest, helpers, root) };
    views.set(file, { mark, root, value });
    return value;
  } catch {
    return undefined;
  }
}

export function liveSession(claudeHome, repo) {
  const dir = join(claudeHome, "projects", repo.replace(/[^a-zA-Z0-9]/g, "-"));
  if (!existsSync(dir)) return undefined;
  const newest = readdirSync(dir)
    .filter((name) => name.endsWith(".jsonl"))
    .map((name) => ({ name, at: statSync(join(dir, name)).mtimeMs }))
    .sort((a, b) => b.at - a.at)[0];
  if (newest === undefined || Date.now() - newest.at > RECENT_MS) return undefined;
  const session = basename(newest.name, ".jsonl");
  const found = activity(claudeHome, session, repo);
  return found ? { session, activity: found } : undefined;
}

function stepsIn(file, who) {
  const { digest } = follow(file);
  return [...digest.useLines, ...digest.saidLines].map((step) => ({ ...step, who }));
}

export function sessionSteps(claudeHome, sessionId, who) {
  const dir = sessionDir(claudeHome, sessionId);
  if (dir === undefined) return undefined;
  try {
    const steps = stepsIn(join(dir, `${sessionId}.jsonl`), who);
    for (const helper of subagentFiles(join(dir, sessionId))) steps.push(...stepsIn(helper, metaOf(helper).description || "helper agent"));
    return steps.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  } catch {
    return undefined;
  }
}

export function liveAction(claudeHome, repo) {
  const live = liveSession(claudeHome, repo);
  if (!live?.activity.last) return undefined;
  const helpers = live.activity.subagents.filter((agent) => !agent.endedAt || Date.now() - Date.parse(agent.endedAt) < 60_000).length;
  return { ...live.activity.last, session: live.session, subagents: helpers };
}
