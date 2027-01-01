import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROLES_DIR = join(dirname(fileURLToPath(import.meta.url)), "../roles");
export const EFFORTS = ["low", "medium", "high", "xhigh"];

const OWN_SETTINGS = ["name", "description", "model", "effort", "engine"];

function parse(file) {
  const text = readFileSync(file, "utf8");
  const split = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const head = Object.fromEntries((split?.[1] ?? "").split("\n").flatMap((line) => {
    const pair = line.match(/^([\w-]+):\s*(.+)$/);
    return pair ? [[pair[1], pair[2].trim()]] : [];
  }));
  const body = split?.[2] ?? text;
  const [main, ...rest] = body.split(/^## (.+)$/m);
  const parts = new Map([["", main.trim()]]);
  for (let at = 0; at < rest.length; at += 2) parts.set(rest[at].trim(), rest[at + 1].trim());
  return { head, parts, body };
}

const list = (text = "") => text.split(",").map((item) => item.trim()).filter(Boolean);

function filled(text, values = {}) {
  return text
    .split("\n")
    .map((line) => line.replace(/\{([a-z]+)\}/g, (slot, name) => (Object.hasOwn(values, name) ? String(values[name]) : slot)))
    .filter((line) => line !== "");
}

export function fill(text, values) {
  return filled(text, values).join(" ");
}

function levelIn(file, head, name) {
  const level = head[name];
  if (level !== undefined && !EFFORTS.includes(level)) throw new Error(`${file}: ${name} is "${level}", which is not a level. Use ${EFFORTS.join(", ")}.`);
  return level;
}

function agent(key, file, head, parts) {
  return {
    key,
    file,
    name: head.name ?? key,
    description: head.description,
    model: head.model,
    engine: head.engine,
    effort: levelIn(file, head, "effort"),
    hardEffort: levelIn(file, head, "hard-effort"),
    securityEffort: levelIn(file, head, "security-effort"),
    tools: list(head.tools),
    skills: list(head.skills),
    helpers: list(head.helpers).map((entry) => {
      const [name, model] = entry.split(/\s+/);
      return { name, model, effort: levelIn(file, head, "helper-effort"), tools: list(head[`${name}-tools`]), prompt: fill(parts.get(name) ?? "") };
    }),
    maxUsd: head["max-usd"] === undefined ? undefined : Number(head["max-usd"]),
    minutes: head.minutes === undefined ? undefined : Number(head.minutes),
    order: Number(head.order ?? Number.MAX_SAFE_INTEGER),
    body: parts.get(""),
    say: (part, values) => fill(parts.get(part) ?? "", values),
    lay: (part, values) => filled(parts.get(part) ?? "", values).join("\n"),
  };
}

export function role(key) {
  const file = join(ROLES_DIR, `${key}.md`);
  const { head, parts, body } = parse(file);
  return { ...agent(key, file, head, parts), whole: body.trim() };
}

export function roles() {
  return readdirSync(ROLES_DIR)
    .filter((name) => name.endsWith(".md"))
    .map((name) => role(basename(name, ".md")))
    .sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
}

export function withOwn(key, own) {
  const builtIn = parse(join(ROLES_DIR, `${key}.md`));
  if (own === undefined || !existsSync(own)) return { ...agent(key, join(ROLES_DIR, `${key}.md`), builtIn.head, builtIn.parts), voice: undefined };
  const { head, body } = parse(own);
  const taken = Object.fromEntries(OWN_SETTINGS.filter((name) => head[name] !== undefined && (name !== "effort" || EFFORTS.includes(head[name]))).map((name) => [name, head[name]]));
  return { ...agent(key, own, { ...builtIn.head, ...taken }, builtIn.parts), ownName: head.name, ownModel: head.model, voice: body.trim().replace(/\s+/g, " ") };
}
