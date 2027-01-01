import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ROLES_DIR, fill, withOwn } from "./roles.mjs";

const BUILT_IN = join(dirname(fileURLToPath(import.meta.url)), "../arena");
const OWN = "tickets/arena";

export function slug(name) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

const PREFIX = "researcher-";

function lens(key, own) {
  const builtIn = existsSync(join(ROLES_DIR, `${PREFIX}${key}.md`));
  const found = withOwn(builtIn ? `${PREFIX}${key}` : "researcher", own);
  const name = own === undefined ? found.name : (found.ownName ?? key);
  return { ...found, key, name, focus: found.voice ?? fill(found.body) };
}

function keys(dir, prefix) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => name.startsWith(prefix) && name.endsWith(".md")).map((name) => name.slice(prefix.length, -".md".length)).sort();
}

export function knownLenses(config) {
  const own = join(config.repo, OWN, "lenses");
  return new Map([
    ...keys(ROLES_DIR, PREFIX).map((key) => [key, lens(key)]),
    ...keys(own, "").map((key) => [key, lens(key, join(own, `${key}.md`))]),
  ]);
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
