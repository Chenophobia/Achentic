#!/usr/bin/env node
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, readdirSync, statSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RECENT_MS = 30 * 60_000;
const TOOL_MS = 15 * 60_000;
const THINK_MS = 3 * 60_000;
const WRITING_MS = 60_000;
const TAIL_BYTES = 400_000;
const HEAD_BYTES = 100_000;
const MAX_SESSIONS = 40;
const MAX_HELPERS = 30;
const EVERY_MS = 5000;

function chunk(file, bytes, fromEnd) {
  const handle = openSync(file, "r");
  try {
    const size = fstatSync(handle).size;
    const length = Math.min(size, bytes);
    const start = fromEnd ? size - length : 0;
    const buffer = Buffer.alloc(length);
    readSync(handle, buffer, 0, length, start);
    const pieces = buffer.toString("utf8").split("\n");
    if (fromEnd && start > 0) pieces.shift();
    if (!fromEnd && length < size) pieces.pop();
    return pieces;
  } finally {
    closeSync(handle);
  }
}

function rows(pieces) {
  const found = [];
  for (const piece of pieces) {
    if (piece.trim() === "") continue;
    try {
      found.push(JSON.parse(piece));
    } catch {}
  }
  return found;
}

function short(text, limit = 90) {
  const flat = String(text ?? "").replace(/\s+/g, " ").trim();
  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
}

function blocks(row) {
  const content = row.message?.content;
  return Array.isArray(content) ? content : [];
}

function turns(all) {
  return all.filter((row) => (row.type === "user" || row.type === "assistant") && row.message !== undefined && row.isMeta !== true);
}

function describe(use) {
  const input = use.input ?? {};
  if (use.name === "Bash" || use.name === "PowerShell") return short(input.command);
  if (use.name === "Agent" || use.name === "Task") return short(input.description);
  if (use.name === "Skill") return short(input.skill);
  return short(input.file_path ?? input.pattern ?? input.query ?? input.url ?? "");
}

function lastAction(all) {
  for (const row of [...all].reverse()) {
    if (row.type !== "assistant") continue;
    const use = blocks(row).findLast((block) => block.type === "tool_use");
    if (use) return { at: row.timestamp, tool: String(use.name), text: describe(use) };
  }
  return undefined;
}

function plain(text) {
  return short(String(text).replace(/<([a-z-]+)>[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " "), 100);
}

function title(all) {
  const named = all.map((row) => row.customTitle ?? row.aiTitle ?? row.summary).filter((value) => typeof value === "string" && value !== "").at(-1);
  if (named) return short(named, 100);
  for (const row of all) {
    if (row.type !== "user" || row.isMeta === true) continue;
    const content = row.message?.content;
    const text = typeof content === "string" ? content : blocks(row).find((block) => block.type === "text")?.text;
    if (text && plain(text) !== "") return plain(text);
  }
  return "";
}

export function stateOf(all, ageMs) {
  const last = turns(all).at(-1);
  if (last === undefined) return "idle";
  if (last.type === "user") return ageMs < THINK_MS ? "working" : "idle";
  if (blocks(last).some((block) => block.type === "tool_use")) return ageMs < TOOL_MS ? "working" : "idle";
  return last.message?.stop_reason !== "end_turn" && ageMs < WRITING_MS ? "working" : "idle";
}

function folderName(path) {
  return String(path ?? "").split(/[\\/]/).filter(Boolean).at(-1) ?? "";
}

function helpers(folder, now) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith(".jsonl"))
    .map((name) => ({ name, at: statSync(join(folder, name)).mtimeMs }))
    .filter((file) => now - file.at < RECENT_MS)
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_HELPERS)
    .map((file) => {
      const all = rows(chunk(join(folder, file.name), TAIL_BYTES, true));
      const metaFile = join(folder, file.name.replace(".jsonl", ".meta.json"));
      let meta = {};
      try {
        meta = JSON.parse(readFileSync(metaFile, "utf8"));
      } catch {}
      return {
        description: short(meta.description ?? title(rows(chunk(join(folder, file.name), HEAD_BYTES, false))), 120),
        kind: String(meta.agentType ?? "agent"),
        state: stateOf(all, now - file.at),
        lastAt: new Date(file.at).toISOString(),
        last: lastAction(all),
      };
    });
}

function session(dir, name, now) {
  const file = join(dir, name);
  const id = name.replace(/\.jsonl$/, "");
  const at = statSync(file).mtimeMs;
  const helped = helpers(join(dir, id, "subagents"), now);
  const newest = Math.max(at, ...helped.map((helper) => Date.parse(helper.lastAt)));
  if (now - newest > RECENT_MS) return undefined;
  const all = rows(chunk(file, TAIL_BYTES, true));
  const opening = rows(chunk(file, HEAD_BYTES, false));
  if (turns(all).length === 0 && turns(opening).length === 0) return undefined;
  const cwd = [...all, ...opening].map((row) => row.cwd).filter(Boolean).at(0);
  const own = stateOf(all, now - at);
  return {
    id,
    project: folderName(cwd) || dir.split(/[\\/]/).at(-1),
    title: title(opening) || title(all),
    model: all.map((row) => row.message?.model).filter((model) => model && model !== "<synthetic>").at(-1),
    state: own === "working" || helped.some((helper) => helper.state === "working") ? "working" : "idle",
    lastAt: new Date(newest).toISOString(),
    last: lastAction(all),
    helpers: helped,
  };
}

export function snapshot(claudeHome, now = Date.now()) {
  const base = join(claudeHome, "projects");
  if (!existsSync(base)) return [];
  const found = [];
  for (const project of readdirSync(base)) {
    const dir = join(base, project);
    let names = [];
    try {
      names = readdirSync(dir).filter((name) => name.endsWith(".jsonl"));
    } catch {}
    for (const name of names) {
      try {
        const one = session(dir, name, now);
        if (one) found.push(one);
      } catch {}
    }
  }
  return found.sort((a, b) => b.lastAt.localeCompare(a.lastAt)).slice(0, MAX_SESSIONS);
}

export async function report({ url, name, claudeHome, token }) {
  const headers = { "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetch(`${url.replace(/\/$/, "")}/api/machines/${encodeURIComponent(name)}`, {
    method: "POST",
    headers,
    body: JSON.stringify({ platform: process.platform, sessions: snapshot(claudeHome) }),
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error(`mission control answered ${response.status}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = process.env;
  const args = process.argv.slice(2);
  const once = args.includes("--once");
  const [url = env.ACHENTIC_MC_URL, given] = args.filter((arg) => arg !== "--once");
  const config = {
    url,
    name: (given ?? env.ACHENTIC_MACHINE ?? hostname()).replace(/[^\w.-]/g, "-").slice(0, 60),
    claudeHome: env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"),
    token: env.ACHENTIC_MC_TOKEN ?? "",
  };
  if (once) {
    console.log(JSON.stringify(snapshot(config.claudeHome), null, 2));
  } else if (!config.url) {
    console.error("usage: node reporter.mjs <mission control address, such as http://192.168.1.123:4400> [machine name]\n       node reporter.mjs --once   (print what would be sent, send nothing)");
    process.exit(1);
  } else {
    let said = "";
    const tick = async () => {
      let now = `reporting ${config.name} to ${config.url}`;
      try {
        await report(config);
      } catch (error) {
        now = `cannot reach ${config.url}: ${error.message}. Trying again every ${EVERY_MS / 1000} seconds.`;
      }
      if (now !== said) console.log(now);
      said = now;
    };
    await tick();
    setInterval(tick, EVERY_MS);
  }
}
