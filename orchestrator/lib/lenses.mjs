import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BUILT_IN = join(dirname(fileURLToPath(import.meta.url)), "../arena");
const OWN = "tickets/arena";
const MAX_LENSES = 5;
const DEFAULT_ORDER = ["minimalist", "sceptic", "scalability", "speed", "user-advocate"];

export function slug(name) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function readLens(file) {
  const text = readFileSync(file, "utf8");
  const split = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const head = Object.fromEntries(
    (split?.[1] ?? "").split("\n").flatMap((line) => {
      const pair = line.match(/^(\w+):\s*(.+)$/);
      return pair ? [[pair[1], pair[2].trim()]] : [];
    }),
  );
  const key = basename(file, ".md");
  const body = (split?.[2] ?? text).trim();
  return { key, name: head.name ?? key, model: head.model, engine: head.engine, body, focus: body.replace(/\s+/g, " ") };
}

function folder(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => name.endsWith(".md")).sort().map((name) => readLens(join(dir, name)));
}

export function knownLenses(config) {
  return new Map([...folder(join(BUILT_IN, "lenses")), ...folder(join(config.repo, OWN, "lenses"))].map((lens) => [lens.key, lens]));
}

export function lensesFor(config, asked) {
  if (asked === undefined || asked.auto) return { unknown: [] };
  const known = knownLenses(config);
  const wanted = asked.names ?? (config.arenaLenses ?? DEFAULT_ORDER).slice(0, asked.count);
  const keys = [...new Set(wanted.map(slug))];
  const lenses = keys.filter((key) => known.has(key)).slice(0, MAX_LENSES).map((key) => known.get(key));
  return { lenses: lenses.length >= 2 ? lenses : undefined, unknown: keys.filter((key) => !known.has(key)) };
}

export function rubricFor(config) {
  const own = join(config.repo, OWN, "rubric.md");
  return readFileSync(existsSync(own) ? own : join(BUILT_IN, "rubric.md"), "utf8").trim();
}

const LESSONS_SHOWN = 40;

export function lessonsFor(config) {
  const shared = config.lessons !== undefined && existsSync(config.lessons) ? readFileSync(config.lessons, "utf8") : "";
  const lines = `${readFileSync(join(BUILT_IN, "lessons.md"), "utf8")}\n${shared}`.split("\n").filter((line) => line.startsWith("- "));
  return [...new Set(lines)].slice(-LESSONS_SHOWN).join("\n");
}

export function learn(config, lesson, source) {
  if (config.lessons === undefined) return false;
  const text = existsSync(config.lessons) ? readFileSync(config.lessons, "utf8") : "";
  const line = `- ${lesson.trim()}`;
  if (`${readFileSync(join(BUILT_IN, "lessons.md"), "utf8")}\n${text}`.split("\n").some((known) => known.startsWith(line))) return false;
  appendFileSync(config.lessons, `${line} (${source})\n`);
  return true;
}
